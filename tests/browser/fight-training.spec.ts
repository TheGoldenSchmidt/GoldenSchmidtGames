import { test, expect, type Locator, type Page } from "@playwright/test";
import { loginTestOwner } from "./account-session";
import { unityFightKey } from "./fight-keys";
import { recordActs } from "./fight-acts";
import { drawnKeys, moveKeys, opponentSide } from "./fight-moves";

const stage = (page: Page) => page.locator(".fight-training-stage");
const time = async (page: Page) => Number(await stage(page).getAttribute("data-time"));
async function openMenu(page: Page) {
  const menu = page.locator(".match-menu");
  if (await menu.getAttribute("open") === null) await menu.locator("summary").tap();
  return page.locator(".fight-training-menu");
}

test("Kampftraining im Web: Trainingspartner, Trefferbild, Werte, Pause, Einzelschritt und Zurücksetzen in beiden Kampfspielen", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await loginTestOwner(page.request);
  await page.goto("/"); await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Kampftraining/ }).tap();
  // The 3D module and fight clips load on demand. Wait for the first install to cache them.
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30000 }).toBe(true);
  await page.context().setOffline(true);
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  await page.getByRole("radio", { name: /^Web/ }).check();
  await page.getByRole("radio", { name: "Blockt hoch" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--schulterkampfvoll")).toBeVisible();
  await expect.poll(() => time(page)).toBeGreaterThan(500);
  await expect(stage(page)).toHaveAttribute("data-mode", "blocken");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300); await page.screenshot({ path: info.outputPath("schulterkampf-training.png") });

  // The partner attacks: the rules judge contacts, the overlay shows the last one.
  const menu = await openMenu(page);
  const combos = page.getByRole("button", { name: "Kombos", exact: true });
  await combos.tap();
  const list = page.getByRole("region", { name: "Kombos am Boden" });
  await expect(list).toContainText("Frontkick2× Angriff, dann ←/→ + Angriff");
  await expect(list).toContainText("Schwert3× Angriff");
  await page.screenshot({ path: info.outputPath("schulterkampf-kombos.png") });
  await combos.tap();
  await menu.getByRole("button", { name: "Greift an" }).tap();
  await expect(stage(page)).toHaveAttribute("data-mode", "angreifen");
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 15000 });
  // Hit feedback (K06): the figures held their poses for the contact's class.
  await expect(page.locator(".match-world")).toHaveAttribute("data-last-stop", /^(light|medium|heavy|block|parry|break):\d+$/, { timeout: 15000 });
  await page.screenshot({ path: info.outputPath("schulterkampf-treffer.png") });
  // Values: own damage straight to 150 %.
  await (await openMenu(page)).getByRole("button", { name: "150" }).first().tap();
  await expect(page.locator(".match-hud__info [role=status]")).toContainText("150 %");
  // Pause holds the time, a single step adds exactly one step of 50 ms.
  await (await openMenu(page)).getByRole("button", { name: "Pause" }).tap();
  await expect(stage(page)).toHaveAttribute("data-paused", "true");
  const paused = await time(page); await page.waitForTimeout(300);
  expect(await time(page)).toBe(paused);
  await (await openMenu(page)).getByRole("button", { name: "Einzelschritt" }).tap();
  await expect.poll(() => time(page)).toBe(paused + 50);
  // Reset: a fresh match that runs again.
  await (await openMenu(page)).getByRole("button", { name: "Zurücksetzen" }).tap();
  await expect(stage(page)).toHaveAttribute("data-paused", "false");
  await expect.poll(() => time(page)).toBeLessThan(paused);
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();

  // Golden Kombat, straight into the fight: a figure with fixed skills brings its faction, any other may choose.
  await page.getByRole("radio", { name: "Golden Kombat" }).check();
  const faction = page.getByRole("combobox", { name: "Deine Fraktion" });
  await page.getByRole("combobox", { name: "Deine Figur" }).selectOption("rig_mc_goldie");
  await expect(faction).toBeDisabled(); await expect(faction).toHaveValue("schatten");
  await page.getByRole("combobox", { name: "Deine Figur" }).selectOption("rig_max");
  await expect(faction).toBeDisabled(); await expect(faction).toHaveValue("garde");
  await page.getByRole("combobox", { name: "Deine Figur" }).selectOption("rig_malik");
  await expect(faction).toBeEnabled(); await faction.selectOption("schatten");
  await page.getByRole("radio", { name: "Greift an" }).check();
  await expect(page.getByRole("radio", { name: /^Web/ })).toBeChecked();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--goldenkombat")).toBeVisible();
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 15000 });
  await page.getByRole("button", { name: "Angriff", exact: true }).tap();
  await page.waitForTimeout(200); await page.screenshot({ path: info.outputPath("golden-kombat-training.png") });
  await (await openMenu(page)).getByRole("button", { name: "Trefferbild aus" }).tap();

  // The input display names the own presses with their direction and the move they became.
  await (await openMenu(page)).getByRole("button", { name: "Steht" }).tap();
  await (await openMenu(page)).getByRole("button", { name: "Zurücksetzen" }).tap();
  const inputs = page.getByRole("list", { name: "Letzte Eingaben" }).getByRole("listitem");
  await expect(inputs).toHaveCount(0);
  await page.getByRole("button", { name: "Angriff", exact: true }).tap();
  await expect(inputs).toHaveText(["ASchlag"]);
  // The arrows of the combo list point as the fighters stand: to the opponent on the right …
  const moves = page.locator(".gk-moves"), chain = moves.locator("li").filter({ hasText: "Schattenkette" }).locator("kbd").first();
  await combos.tap();
  expect(await opponentSide(moves)).toBe("rechts"); expect(await drawnKeys(chain)).toBe("→ Spezial");
  await moves.getByRole("button", { name: "Schließen" }).tap();
  // … and to the left once the Schattenschritt (↓ + Spezial) led behind the opponent.
  const pad = (await page.locator(".fight-controls").getByRole("group", { name: /Joystick|Bewegen/ }).boundingBox())!, special = (await page.getByRole("button", { name: "Spezial", exact: true }).boundingBox())!;
  const cdp = await page.context().newCDPSession(page), x = pad.x + pad.width / 2, y = pad.y + pad.height / 2;
  const touch = (type: string, points: [number, number][]) => cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id: id + 1 })) });
  const low: [number, number] = [x, y + pad.height * .4];
  await touch("touchStart", [[x, y]]); await touch("touchMove", [low]);
  await expect(stage(page)).toHaveAttribute("data-dir", "runter");
  await touch("touchStart", [low, [special.x + special.width / 2, special.y + special.height / 2]]); await page.waitForTimeout(80); await touch("touchEnd", [low]);
  await expect(inputs.last()).toHaveText("SpezialSchattenschritt");
  await expect(inputs.last().getByRole("img", { name: "runter" })).toBeVisible();
  await touch("touchEnd", []);
  await combos.tap();
  await expect.poll(() => opponentSide(moves)).toBe("links"); expect(await drawnKeys(chain)).toBe("← Spezial"); expect(await moveKeys(moves, "Schattenkette")).toBe("→ Spezial");
  await page.screenshot({ path: info.outputPath("golden-kombat-seitenwechsel.png") });
  await moves.getByRole("button", { name: "Schließen" }).tap();
  await (await openMenu(page)).getByRole("button", { name: "Eingaben aus" }).tap();
  await expect(inputs).toHaveCount(0);
  await (await openMenu(page)).getByRole("button", { name: "Eingaben an" }).tap();
  await expect(inputs).toHaveCount(2);
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();
  await page.getByRole("button", { name: "Zurück" }).first().tap();
  await expect(page.getByRole("button", { name: /Kampftraining/ })).toBeVisible();
  expect(errors).toEqual([]);
});

// The web view draws every special of both free factions with the effect of the Kampf-Pilot (kombatWorld.ts names what runs).
for (const [faction, name, specials] of [
  ["garde", "Goldene Garde", { "": "goldCoin", rechts: "goldBind", links: "goldShield", unten: "goldCrown", oben: "goldStatue", "Luft": "goldDive", "Luft unten": "goldHammer" }],
  ["schatten", "Schattenklan", { "": "shadowBlade", rechts: "chainHook", links: "shadowSlide", unten: "shadowStep", oben: "shadowGeyser", "Luft": "portKick", "Luft unten": "shadowMoon" }]
] as const) test(`Golden Kombat im Web: Effekte aller Spezialangriffe, ${name}`, async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await loginTestOwner(page.request);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/"); await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap(); await page.getByRole("button", { name: /Kampftraining/ }).tap();
  await page.getByRole("radio", { name: "Golden Kombat" }).check(); await page.getByRole("radio", { name: /^Web/ }).check(); await page.getByRole("radio", { name: "Steht" }).check();
  await page.getByRole("combobox", { name: "Deine Fraktion" }).selectOption(faction);
  await page.getByRole("button", { name: "Training starten" }).tap();
  const world = page.locator("[data-fighters]"); await expect(world).toBeVisible({ timeout: 40000 });
  // Everything that ever ran: an effect lasts for about a second.
  await page.evaluate(() => { const seen = new Set<string>(); (window as unknown as { seenSpecials: Set<string> }).seenSpecials = seen; new MutationObserver(list => { for (const { target } of list) for (const id of (target as HTMLElement).dataset.specials?.split(" ") ?? []) if (id) seen.add(id); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-specials"] }); });
  const seen = () => page.evaluate(() => [...(window as unknown as { seenSpecials: Set<string> }).seenSpecials]);
  const middle = async (b: Locator): Promise<[number, number]> => { const r = (await b.boundingBox())!; return [r.x + r.width / 2, r.y + r.height / 2]; };
  const pad = page.locator(".fight-controls").getByRole("group", { name: /Joystick|Bewegen/ }), size = (await pad.boundingBox())!.width, [x, y] = await middle(pad);
  const special = await middle(page.getByRole("button", { name: "Spezial", exact: true })), jump = await middle(page.getByRole("button", { name: "Sprung", exact: true }));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...points: [number, number][]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id: id + 1 })) });
  for (const [how, effect] of Object.entries(specials)) await expect(async () => {
    // From the start, so that the opponent stands on the right.
    await (await openMenu(page)).getByRole("button", { name: "Zurücksetzen" }).tap(); await page.waitForTimeout(400);
    const to = [x + (how === "rechts" ? 1 : how === "links" ? -1 : 0) * size * .4, y + (how === "oben" ? -1 : how.endsWith("unten") ? 1 : 0) * size * .4] as [number, number], steers = to[0] !== x || to[1] !== y;
    if (how.startsWith("Luft")) { await touch("touchStart", jump); await page.waitForTimeout(80); await touch("touchEnd"); await page.waitForTimeout(150); }
    if (steers) { await touch("touchStart", [x, y]); await touch("touchMove", to); await page.waitForTimeout(60); }
    await touch("touchStart", ...steers ? [to, special] : [special]); await page.waitForTimeout(80); await touch("touchEnd");
    await expect.poll(seen, { timeout: 3000, message: effect }).toContain(effect);
  }).toPass({ timeout: 25000 });
  // Nothing stays behind.
  await expect(world).toHaveAttribute("data-specials", "", { timeout: 10000 });
  await page.screenshot({ path: info.outputPath(`spezialangriffe-${faction}.png`) });
  expect(errors).toEqual([]);
});

/** The persistent Unity frame of the training view has loaded its build. */
async function unityLoaded(page: Page) {
  await expect.poll(() => page.frames().some(f => f.url().includes("spiel=online")), { timeout: 30000 }).toBe(true);
  const frame = page.frames().find(f => f.url().includes("spiel=online"))!;
  await frame.waitForFunction(() => (window as unknown as { gsgUnity?: unknown }).gsgUnity, null, { timeout: 150000 });
}

// Unity draws the training like a room's Unity rendering: figures and animations from the build, the rules and the
// partner stay in TypeScript on this device; Unity's own HUD steers, the data panel lies above it and Unity draws the
// hit view from the shapes the app sends (bridge message "debug").
test("Kampftraining mit Unity-Darstellung: Figuren wählen, Unity-HUD steuert, Trefferdaten und Trefferbild, Wechsel zu Web und zurück", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(300000);
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await loginTestOwner(page.request);
  await page.goto("/"); await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Kampftraining/ }).tap();
  await expect(page.getByRole("radio", { name: /^Unity/ })).toBeChecked();
  await page.getByRole("combobox", { name: "Deine Figur" }).selectOption("rig_max");
  await page.getByRole("combobox", { name: "Figur des Partners" }).selectOption("rig_sonnenschmied");
  await page.getByRole("radio", { name: "Greift an" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(stage(page)).toHaveAttribute("data-renderer", "unity");
  await unityLoaded(page);
  await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
  await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
  await expect(page.locator(".unity-match")).toHaveClass(/is-landscape/);
  // The data panel comes from the rules; the partner's attacks are judged there.
  await expect(page.getByLabel("Trefferdaten")).toContainText("Schritt");
  // The hit view reaches Unity with every step: both bodies, and the partner's hit circles while he attacks.
  const unity = page.frames().find(f => f.url().includes("spiel=online"))!;
  type Shape = { kind: string; fighter?: string };
  type HitView = { paused: boolean; boxes: Shape[]; circles: Shape[] };
  await unity.evaluate(() => window.addEventListener("message", e => {
    const payload = (e.data as { payload?: { type?: string } })?.payload;
    if (payload?.type === "debug") (window as unknown as { gsgHitView?: unknown }).gsgHitView = payload;
  }));
  const hitView = () => unity.evaluate(() => (window as unknown as { gsgHitView?: HitView }).gsgHitView);
  await expect.poll(async () => (await hitView())?.boxes.filter(b => b.kind !== "last").length, { timeout: 10000 }).toBe(2);
  await expect.poll(async () => (await hitView())?.circles.length ?? 0, { timeout: 20000 }).toBeGreaterThan(0);
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 20000 });
  // Only live shapes follow the interpolated fighter. Impact history stays in world space.
  await expect.poll(async () => {
    const data = await hitView();
    if (!data) return false;
    const owners = new Set(data.boxes.map(b => b.fighter).filter(Boolean));
    return owners.size === 2 && [...data.boxes, ...data.circles].every(shape =>
      shape.kind === "last" ? !shape.fighter : !!shape.fighter && owners.has(shape.fighter));
  }).toBe(true);
  // Unity's attack button (big one in the corner of the landscape frame) reaches the training's rules.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchEnd", points: [number, number][]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
  // Portrait: the landscape frame is turned, a landscape point (x, y) lies at (390 − y, x) on the screen.
  const screen = ([x, y]: [number, number]): [number, number] => [390 - y, x];
  const attack = screen(unityFightKey("main"));
  await expect.poll(async () => {
    await touch("touchStart", [attack]); await page.waitForTimeout(80); await touch("touchEnd", []);
    return stage(page).getAttribute("data-last");
  }, { timeout: 20000, intervals: [250] }).toMatch(/^du:/);
  await page.screenshot({ path: info.outputPath("schulterkampf-unity-training.png") });
  // Unity receives the same pause state even when there are no new snapshots.
  await (await openMenu(page)).getByRole("button", { name: "Pause" }).tap();
  await expect.poll(async () => (await hitView())?.paused).toBe(true);
  const paused = await time(page);
  await (await openMenu(page)).getByRole("button", { name: "Einzelschritt" }).tap();
  await expect.poll(() => time(page)).toBe(paused + 50);
  await expect.poll(async () => (await hitView())?.paused).toBe(true);
  await (await openMenu(page)).getByRole("button", { name: "Weiter", exact: true }).tap();
  await expect.poll(async () => (await hitView())?.paused).toBe(false);
  // Switched off, Unity gets an empty hit view and the data panel goes; switched on again, both are back.
  await (await openMenu(page)).getByRole("button", { name: "Trefferbild aus" }).tap();
  await expect.poll(async () => (await hitView())?.boxes.length, { timeout: 10000 }).toBe(0);
  await expect(page.getByLabel("Trefferdaten")).toHaveCount(0);
  await (await openMenu(page)).getByRole("button", { name: "Trefferbild an" }).tap();
  await expect.poll(async () => (await hitView())?.boxes.length ?? 0, { timeout: 10000 }).toBeGreaterThanOrEqual(2);
  await page.locator(".match-menu summary").tap();
  // Direction keys chosen in the menu ⋯ apply in Unity at once: the cross at the left edge steers.
  await openMenu(page);
  await page.locator(".match-menu__panel").getByRole("button", { name: "Richtungstasten", exact: true }).tap();
  await page.locator(".match-menu summary").tap();
  // Unity draws only about 8 frames per second in the test browser: a touch reaches the rules after up to a second.
  const up = screen(unityFightKey("dpad-up"));
  await expect.poll(async () => {
    await touch("touchStart", [up]); await page.waitForTimeout(1500);
    const read = await stage(page).getAttribute("data-dir"); await touch("touchEnd", []); return read;
  }, { timeout: 30000, intervals: [500] }).toBe("oben");
  await touch("touchStart", [screen(unityFightKey("dpad-right"))]);
  await expect.poll(() => stage(page).getAttribute("data-dir"), { timeout: 10000 }).toBe("seitlich");
  await page.screenshot({ path: info.outputPath("schulterkampf-unity-richtungstasten.png") });
  await touch("touchEnd", []);
  await expect.poll(() => stage(page).getAttribute("data-dir"), { timeout: 10000 }).toBe("neutral");
  // The active Unity HUD receives the layout, with no scene restart. Direction is not mirrored.
  await openMenu(page);
  const panel = page.locator(".match-menu__panel");
  await panel.getByRole("button", { name: "Rechts", exact: true }).tap();
  await panel.getByRole("button", { name: "80 %", exact: true }).tap();
  await page.locator(".match-menu summary").tap();
  const [dx, dy] = unityFightKey("dpad");
  const arm = unityFightKey("dpad-right")[0] - dx;
  const right = screen([844 - dx + arm, dy]), left = screen([844 - dx - arm, dy]);
  await touch("touchStart", [right]);
  await expect(stage(page)).toHaveAttribute("data-dir", "seitlich", { timeout: 10000 });
  await touch("touchStart", [right, left]);
  await expect(stage(page)).toHaveAttribute("data-dir", "neutral", { timeout: 10000 });
  await touch("touchEnd", []);
  await page.screenshot({ path: info.outputPath("schulterkampf-unity-rechts.png") });

  // Web with the hit overlay and back to Unity: the frame stays loaded.
  await (await openMenu(page)).getByRole("button", { name: "Web", exact: true }).tap();
  await expect(stage(page)).toHaveAttribute("data-renderer", "web");
  await expect(page.locator(".match-game")).not.toHaveClass(/is-unity/);
  await expect(page.locator(".fight-controls")).toHaveAttribute("data-move-side", "right");
  await expect(page.locator(".fight-arc")).toHaveCSS("opacity", "0.8");
  await (await openMenu(page)).getByRole("button", { name: "Unity", exact: true }).tap();
  await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 60000 });
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();

  // Golden Kombat in Unity: straight into the fight, both figures with their fixed skills.
  await page.getByRole("radio", { name: "Golden Kombat" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--goldenkombat")).toHaveClass(/is-unity-hud/, { timeout: 60000 });
  await expect(page.getByLabel("Trefferdaten")).toContainText("Schritt");
  await expect(stage(page)).toHaveAttribute("data-last", "partner:Treffer", { timeout: 20000 });
  // The choice stays: Golden Kombat starts with the direction keys on the right (setup message).
  await touch("touchStart", [right]);
  await expect(stage(page)).toHaveAttribute("data-dir", "vor", { timeout: 10000 });
  await touch("touchEnd", []);
  await page.waitForTimeout(500); await page.screenshot({ path: info.outputPath("golden-kombat-unity-training.png") });
  // Unity's own controls recognise the double tap as well, timed by the touches: it counts at the test browser's 8 frames per second.
  await (await openMenu(page)).getByRole("button", { name: "Steht" }).tap();
  await page.locator(".match-menu summary").tap();
  const moves = await recordActs(page);
  await expect.poll(async () => {
    // By the clock: waiting for the busy browser to confirm each touch would stretch the taps to over 300 ms.
    const sent: Promise<unknown>[] = [], rest = () => new Promise(done => setTimeout(done, 90));
    for (let i = 0; i < 2; i++) {
      sent.push(touch("touchStart", [left])); await rest();
      sent.push(touch("touchEnd", [])); await rest();
    }
    await Promise.all(sent); await page.waitForTimeout(400);
    return moves.acts();
  }, { timeout: 40000, intervals: [600] }).toContain("gEvade");
  await page.screenshot({ path: info.outputPath("golden-kombat-unity-ausweichen.png") });
  // The input display lies over Unity as well. Unity's combo list fills the screen: the app's displays leave while it is open.
  const inputs = page.getByRole("list", { name: "Letzte Eingaben" });
  await expect(inputs).toContainText("Ausweichschritt");
  // With the movement on the right, the thumb arc lies on the left and the list's button at the right edge.
  const [ax, ay] = unityFightKey("main"), strike = screen([844 - ax, ay]), list = screen([844 - 63, 106]);
  // The step has to be over: an attack within its 360 ms is rightly „zu früh“.
  await expect(page.getByLabel("Trefferdaten")).toContainText("Du: frei");
  await touch("touchStart", [strike]); await page.waitForTimeout(80); await touch("touchEnd", []);
  await expect(inputs.getByRole("listitem").last()).toHaveText("ASchlag", { timeout: 10000 });
  await expect.poll(async () => {
    await touch("touchStart", [list]); await page.waitForTimeout(150); await touch("touchEnd", []); await page.waitForTimeout(900);
    return inputs.count();
  }, { timeout: 20000, intervals: [200] }).toBe(0);
  await expect(page.getByLabel("Trefferdaten")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("golden-kombat-unity-komboliste.png") });
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();
  expect(errors).toEqual([]);
});

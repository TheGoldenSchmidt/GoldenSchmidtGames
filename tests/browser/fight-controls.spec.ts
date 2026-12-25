import { test, expect, type Page } from "@playwright/test";
import { loginTestOwner } from "./account-session";
import { recordActs } from "./fight-acts";
import { moveKeys } from "./fight-moves";

/**
 * Touch controls of the fighting games (web view): movement on either side, the thumb arc opposite,
 * sizes and opacity in the HUD menu and in the account dialog. Played in
 * the developers' fight training, which runs on this phone; `data-dir` is the direction the rules read.
 */
const stage = (page: Page) => page.locator(".fight-training-stage");
const dir = (page: Page) => stage(page).getAttribute("data-dir");
type Box = { x: number; y: number; width: number; height: number };

async function openMenu(page: Page) {
  const menu = page.locator(".match-menu");
  if (await menu.getAttribute("open") === null) await menu.locator("summary").tap();
  return menu.locator(".match-menu__panel");
}
async function closeMenu(page: Page) {
  const menu = page.locator(".match-menu");
  if (await menu.getAttribute("open") !== null) await menu.locator("summary").tap();
}
async function arcBoxes(page: Page) {
  return Promise.all((await page.locator(".fight-arc > button").all()).map(async button => ({ name: await button.getAttribute("aria-label"), box: (await button.boundingBox())! })));
}
/** Every key ≥ 44 px, round keys apart by at least 4 px, all of them in the lower right corner. */
function checkArc(keys: { name: string | null; box: Box }[], view: { width: number; height: number }, reach: number) {
  for (const { name, box } of keys) {
    expect(Math.min(box.width, box.height), `${name} ≥ 44 px`).toBeGreaterThanOrEqual(43.5);
    expect(box.x, `${name} rechts`).toBeGreaterThanOrEqual(view.width - reach);
    expect(box.y, `${name} unten`).toBeGreaterThanOrEqual(view.height - reach);
  }
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = keys[i].box, b = keys[j].box;
    const apart = Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) - a.width / 2 - b.width / 2;
    expect(apart, `${keys[i].name} / ${keys[j].name}`).toBeGreaterThanOrEqual(4);
  }
  const main = keys[0].box;
  expect(view.width - main.x - main.width, "Haupttaste am rechten Rand").toBeLessThanOrEqual(12);
  expect(view.height - main.y - main.height, "Haupttaste am unteren Rand").toBeLessThanOrEqual(12);
}

test("Kampfsteuerung: Joystick und Richtungstasten, kompakter Daumenbogen, Größen und Einstellung", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await loginTestOwner(page.request);
  await page.goto("/"); await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Kampftraining/ }).tap();
  await page.getByRole("radio", { name: /^Web/ }).check();
  await page.getByRole("radio", { name: "Steht" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--schulterkampfvoll")).toBeVisible();
  const view = { width: 844, height: 390 };
  await page.setViewportSize(view);
  await expect.poll(() => dir(page)).toBe("neutral");

  // Default: joystick, medium keys. Angriff sits in the corner, the arc stays within 220 px of the corner.
  await expect(page.locator(".fight-controls")).toHaveAttribute("data-pad", "stick");
  const keys = await arcBoxes(page);
  expect(keys.map(key => key.name)).toEqual(["Angriff", "Sprung", "Spezial", "Block", "Aufheben"]);
  checkArc(keys, view, 220);
  expect(keys[0].box.width).toBeCloseTo(66, 0);
  const rest = (await page.locator(".fight-stick").boundingBox())!;
  expect(rest.x).toBeLessThanOrEqual(12); expect(view.height - rest.y - rest.height).toBeLessThanOrEqual(12);
  await page.screenshot({ path: info.outputPath("joystick-mittel.png") });

  // The joystick appears under the thumb; a small slide stays in the dead zone, a long one reads sideways or up.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
  await touch("touchStart", [[220, 260]]);
  const placed = (await page.locator(".fight-stick").boundingBox())!;
  expect(placed.x + placed.width / 2).toBeCloseTo(220, 0); expect(placed.y + placed.height / 2).toBeCloseTo(260, 0);
  await touch("touchMove", [[225, 260]]);
  await page.waitForTimeout(150); expect(await dir(page)).toBe("neutral");
  await touch("touchMove", [[262, 260]]);
  await expect.poll(() => dir(page)).toBe("seitlich");
  await page.screenshot({ path: info.outputPath("joystick-aktiv.png") });
  await touch("touchMove", [[220, 218]]);
  await expect.poll(() => dir(page)).toBe("oben");
  // With the stick held, a second thumb hits Angriff.
  const attack = keys[0].box;
  await touch("touchStart", [[220, 218], [attack.x + attack.width / 2, attack.y + attack.height / 2]]);
  await touch("touchEnd", []);
  await expect.poll(() => dir(page)).toBe("neutral");

  // Mirror the control positions, never the input. The floating joystick still appears under the thumb.
  const layout = await openMenu(page);
  await layout.getByRole("button", { name: "Rechts", exact: true }).tap();
  await layout.getByRole("button", { name: "80 %", exact: true }).tap();
  await closeMenu(page);
  const mirrored = await arcBoxes(page);
  checkArc(mirrored.map(({ name, box }) => ({ name, box: { ...box, x: view.width - box.x - box.width } })), view, 220);
  await expect(page.locator(".fight-arc")).toHaveCSS("opacity", "0.8");
  const rightRest = (await page.locator(".fight-stick").boundingBox())!;
  expect(view.width - rightRest.x - rightRest.width).toBeCloseTo(rest.x, 0);
  await touch("touchStart", [[670, 260]]);
  await touch("touchMove", [[670, 205]]);
  await expect.poll(() => dir(page)).toBe("oben");
  const moved = (await page.locator(".fight-stick").boundingBox())!;
  expect(moved.x + moved.width / 2).toBeCloseTo(670, 0);
  await page.screenshot({ path: info.outputPath("joystick-rechts.png") });
  await touch("touchEnd", []);
  await expect.poll(() => dir(page)).toBe("neutral");

  // Menu ⋯: switching to direction keys and small keys applies at once and neutralises the input.
  const panel = await openMenu(page);
  await expect(panel.getByRole("group", { name: "Bewegung in Kampfspielen" })).toBeVisible();
  await panel.getByRole("button", { name: "Links", exact: true }).tap();
  await panel.getByRole("button", { name: "Richtungstasten", exact: true }).tap();
  await panel.getByRole("button", { name: "Klein", exact: true }).tap();
  await expect(panel.getByRole("button", { name: "Richtungstasten", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("menue-steuerung.png") });
  await closeMenu(page);
  await expect(page.locator(".fight-controls")).toHaveAttribute("data-pad", "dpad");
  await expect(page.getByRole("group", { name: "Joystick" })).toHaveCount(0);
  const small = await arcBoxes(page);
  checkArc(small, view, 200);
  expect(small[0].box.width).toBeLessThan(keys[0].box.width);
  const pad = (await page.getByRole("group", { name: "Richtungstasten" }).boundingBox())!;
  expect(pad.x).toBeLessThanOrEqual(12); expect(view.height - pad.y - pad.height).toBeLessThanOrEqual(12);
  await page.screenshot({ path: info.outputPath("richtungstasten-klein.png") });

  // Direction keys: the arm under the thumb, sliding to the next arm changes it, the centre is neutral.
  const cx = pad.x + pad.width / 2, cy = pad.y + pad.height / 2, arm = pad.width * .38;
  await touch("touchStart", [[cx, cy - arm]]);
  await expect.poll(() => dir(page)).toBe("oben");
  await expect(page.locator(".fight-dpad__arm--up")).toHaveClass(/is-on/);
  await touch("touchMove", [[cx + arm, cy]]);
  await expect.poll(() => dir(page)).toBe("seitlich");
  await touch("touchMove", [[cx, cy + arm]]);
  await expect.poll(() => dir(page)).toBe("unten");
  await touch("touchMove", [[cx + 3, cy + 2]]);
  await expect.poll(() => dir(page)).toBe("neutral");
  await touch("touchEnd", []);

  // Holding opposite directions cancels that axis. Sliding the second thumb can create a diagonal.
  await touch("touchStart", [[cx + arm, cy]]);
  await expect.poll(() => dir(page)).toBe("seitlich");
  await touch("touchStart", [[cx + arm, cy], [cx - arm, cy]]);
  await expect.poll(() => dir(page)).toBe("neutral");
  await touch("touchMove", [[cx + arm, cy], [cx, cy - arm]]);
  await expect(page.locator(".fight-dpad__arm.is-on")).toHaveCount(2);
  await expect.poll(() => dir(page)).toBe("oben");
  await touch("touchEnd", []);
  await expect.poll(() => dir(page)).toBe("neutral");

  // Large keys still keep their distance and the corner.
  await (await openMenu(page)).getByRole("button", { name: "Groß", exact: true }).tap();
  await closeMenu(page);
  const large = await arcBoxes(page);
  checkArc(large, view, 260);
  expect(large[0].box.width).toBeGreaterThan(keys[0].box.width);
  await page.screenshot({ path: info.outputPath("richtungstasten-gross.png") });

  // Golden Kombat: six keys incl. Wurf and Ulti on the edges, the combo list above the direction keys.
  await (await openMenu(page)).getByRole("button", { name: "Mittel", exact: true }).tap();
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();
  await page.getByRole("radio", { name: "Golden Kombat" }).check();
  await page.getByRole("radio", { name: "Steht" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--goldenkombat")).toBeVisible();
  await expect(page.locator(".fight-controls")).toHaveAttribute("data-pad", "dpad");
  const kombat = await arcBoxes(page);
  expect(kombat.map(key => key.name)).toEqual(["Angriff", "Sprung", "Spezial", "Block", "Wurf", "Ulti"]);
  checkArc(kombat, view, 220);
  const combos = (await page.getByRole("button", { name: "Kombos", exact: true }).boundingBox())!, gkPad = (await page.getByRole("group", { name: "Richtungstasten" }).boundingBox())!;
  expect(combos.y + combos.height).toBeLessThanOrEqual(gkPad.y);
  await page.getByRole("button", { name: "Kombos", exact: true }).tap();
  const help = page.locator(".gk-moves");
  await expect(help).toContainText("A = Angriff");
  expect(await moveKeys(help, "Aufwärtshaken")).toBe("↑A");
  await help.getByRole("button", { name: "Schließen" }).tap();
  const gx = gkPad.x + gkPad.width / 2, gy = gkPad.y + gkPad.height / 2;
  await touch("touchStart", [[gx + gkPad.width * .38, gy]]);
  await expect.poll(() => dir(page)).toBe("vor");
  await touch("touchMove", [[gx + gkPad.width * .30, gy + gkPad.height * .30]]);
  await expect.poll(() => dir(page)).toBe("runter-vor");
  await touch("touchMove", [[gx - gkPad.width * .38, gy]]);
  await expect.poll(() => dir(page)).toBe("zurück");
  await touch("touchEnd", []);
  await page.screenshot({ path: info.outputPath("kombat-richtungstasten.png") });

  // Two quick taps on an arm are a step: towards the opponent a dash, away from them an evade step. One long press only walks.
  await page.getByRole("button", { name: "Kombos", exact: true }).tap();
  expect(await moveKeys(help, "Vorstoß")).toBe("→→");
  expect(await moveKeys(help, "Ausweichschritt")).toBe("←←");
  await help.getByRole("button", { name: "Schließen" }).tap();
  const moves = await recordActs(page);
  const touches: Promise<unknown>[] = [];
  // Like a finger, which does not wait for the picture: awaiting every touch would stretch 60 ms to 280 ms at ten frames a second.
  const flick = async (from: [number, number], to: [number, number], hold = 60) => {
    const sent = [touch("touchStart", [from])];
    if (from[0] !== to[0]) sent.push(touch("touchMove", [to]));
    await page.waitForTimeout(hold); sent.push(touch("touchEnd", []));
    touches.push(...sent);
  };
  /** Until the page has handled the last flick. Chromium drops the click of a tap right after a quick swipe, so the menu waits a moment. */
  const settled = async () => { await Promise.all(touches.splice(0)); await page.waitForTimeout(1200); };
  const forward: [number, number] = [gx + gkPad.width * .38, gy], back: [number, number] = [gx - gkPad.width * .38, gy];
  await flick(forward, forward, 400); await page.waitForTimeout(80); await flick(forward, forward);
  await page.waitForTimeout(400); expect(await moves.acts()).toEqual([]);
  await flick(back, back); await page.waitForTimeout(80); await flick(back, back);
  await expect.poll(moves.acts).toEqual(["gEvade"]);
  await page.waitForTimeout(500); await moves.clear();
  await flick(forward, forward); await page.waitForTimeout(80); await flick(forward, forward);
  await expect.poll(moves.acts).toEqual(["gDash"]);
  await settled();
  // The same with the joystick: two flicks from anywhere in its zone.
  await (await openMenu(page)).getByRole("button", { name: "Joystick", exact: true }).tap();
  await closeMenu(page); await moves.clear();
  await flick([220, 260], [175, 260]); await page.waitForTimeout(80); await flick([222, 262], [177, 262]);
  await expect.poll(moves.acts).toEqual(["gEvade"]);
  await page.waitForTimeout(500); await moves.clear();
  await flick([220, 260], [265, 260]); await page.waitForTimeout(80); await flick([222, 262], [267, 262]);
  await expect.poll(moves.acts).toEqual(["gDash"]);
  await settled();
  await (await openMenu(page)).getByRole("button", { name: "Richtungstasten", exact: true }).tap();
  await closeMenu(page);

  // The six keys and the combo shortcut swap sides too. Pressing the right arm still means forward.
  await (await openMenu(page)).getByRole("button", { name: "Rechts", exact: true }).tap();
  await closeMenu(page);
  const leftKeys = await arcBoxes(page);
  for (const [i, { box }] of leftKeys.entries()) {
    expect(box.x + box.width).toBeCloseTo(view.width - kombat[i].box.x, 0);
    expect(box.y).toBeCloseTo(kombat[i].box.y, 0);
  }
  const rightPad = (await page.locator(".fight-dpad").boundingBox())!;
  expect(rightPad.x + rightPad.width).toBeCloseTo(view.width - gkPad.x, 0);
  const shortcut = (await page.locator(".gk-moves-toggle").boundingBox())!;
  expect(shortcut.x).toBeGreaterThan(view.width / 2);
  expect(shortcut.y + shortcut.height).toBeLessThanOrEqual(rightPad.y);
  await touch("touchStart", [[rightPad.x + rightPad.width * .88, rightPad.y + rightPad.height / 2]]);
  await expect.poll(() => dir(page)).toBe("vor");
  await touch("touchEnd", []);
  await page.screenshot({ path: info.outputPath("kombat-rechts.png") });

  // Portrait turns the game by 90°: the arm towards the screen's right edge is "up" in the game.
  await page.setViewportSize({ width: 390, height: 844 });
  const turned = (await page.getByRole("group", { name: "Richtungstasten" }).boundingBox())!;
  await touch("touchStart", [[turned.x + turned.width / 2 + turned.width * .38, turned.y + turned.height / 2]]);
  await expect.poll(() => dir(page)).toBe("hoch");
  await touch("touchEnd", []);
  await cdp.detach();

  // The choice is stored on this phone and shown in the account dialog, where it can be changed back.
  expect(await page.evaluate(() => localStorage.getItem("gsg.fight.controls"))).toBe(JSON.stringify({ pad: "dpad", size: "m", moveSide: "right", opacity: 80 }));
  await (await openMenu(page)).getByRole("button", { name: "Training beenden" }).tap();
  await page.goto("/");
  await page.getByRole("button", { name: /^Konto:/ }).tap();
  await page.getByText("Steuerung in Kampfspielen").tap();
  const settings = page.getByRole("group", { name: "Bewegung in Kampfspielen" });
  await expect(settings.getByRole("button", { name: "Richtungstasten" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Seite für die Bewegung" }).getByRole("button", { name: "Rechts" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Deckkraft der Steuerung" }).getByRole("button", { name: "80 %" })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("konto-steuerung.png") });
  await settings.getByRole("button", { name: "Joystick" }).tap();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gsg.fight.controls")!).pad)).toBe("stick");
  await page.getByRole("checkbox", { name: /Golden Kombat klassisch/ }).check();
  await page.goto("/");
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Unity-Minispiele/ }).tap();
  await page.getByRole("button", { name: /Kampftraining/ }).tap();
  await page.getByRole("radio", { name: /^Web/ }).check();
  await page.getByRole("radio", { name: "Golden Kombat" }).check();
  await page.getByRole("button", { name: "Training starten" }).tap();
  await expect(page.locator(".match-game--goldenkombat")).toBeVisible();
  expect((await arcBoxes(page)).map(key => key.name)).toEqual(["Schlag", "Tritt", "Spezial", "Block", "Wurf", "Ulti"]);
  await page.getByRole("button", { name: "Kombos", exact: true }).tap();
  expect(await help.locator("kbd").evaluateAll(keys => keys.some(key => /Schlag/.test(key.textContent!) && key.querySelector("[aria-label=runter]")))).toBe(true);
  expect(errors).toEqual([]);
});

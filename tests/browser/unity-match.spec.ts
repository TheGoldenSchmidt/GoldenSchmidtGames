import { test, expect } from "@playwright/test";
import { matchStarted, onlineSession } from "./party-session";
import { unityFightKey } from "./fight-keys";
import { NEUTRAL_MATCH_INPUT, type MatchState } from "../../shared/matches/types";
import type { FightGame } from "../../shared/matches/schulterkampf";
import type { TankGame } from "../../shared/matches/tankTrouble";
import type { ParcoursGame } from "../../shared/matches/parcours";

/** Like people in the intro: wait until the Unity frame (loading since the intro) is up before "Ich bin bereit". */
async function unityLoaded(page: import("@playwright/test").Page) {
  await expect.poll(() => page.frames().some(f => f.url().includes("spiel=online")), { timeout: 30000 }).toBe(true);
  const frame = page.frames().find(f => f.url().includes("spiel=online"))!;
  await frame.waitForFunction(() => (window as unknown as { gsgUnity?: unknown }).gsgUnity, null, { timeout: 150000 });
}

// Unity as the rendering of a room's match: the host picks rendering and view in the game menu before
// "Ich bin bereit"; the room computes Tank Trouble, the persistent Unity frame draws it under the app's controls.
for (const view of ["3rd Person", "1st Person"] as const) test(`Tank Trouble mit Unity-Darstellung (${view}): Host wählt im Spielmenü, Raum rechnet, Unity zeichnet`, async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/CSP-VERSTOSS|\[GSG\] Unbekanntes Spiel/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener("securitypolicyviolation", e => console.log(`CSP-VERSTOSS ${e.violatedDirective} ${e.blockedURI}`)));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "tanks" });
  try {
    // Default: Unity in the overview; the Unity build already loads during the intro.
    const variant = page.getByRole("group", { name: "Variante" }), views = page.getByRole("group", { name: "Ansicht" });
    await expect(variant.getByRole("button", { name: /Unity/ })).toHaveAttribute("aria-pressed", "true");
    await expect(views.getByRole("button", { name: /Draufsicht/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".unity-match iframe")).toHaveAttribute("src", /^\/unity\/spiele\/index\.html\?spiel=online/);
    // The host picks in the intro (the game menu offers the same choice).
    await views.getByRole("button", { name: new RegExp(view) }).tap();
    await expect(views.getByRole("button", { name: new RegExp(view) })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Spielmenü öffnen" }).tap();
    const menu = page.getByRole("dialog", { name: "Spielmenü" });
    await expect(menu.getByLabel("Ansicht", { exact: true })).toHaveValue(view === "3rd Person" ? "third" : "first");
    await menu.getByRole("button", { name: "Spielmenü schließen" }).tap();
    // Only the host chooses.
    await expect(session.action({ type: "look", renderer: "web", view: "top" }, session.ids[1])).rejects.toThrow(/Host/);

    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const match = async () => (await session.state()).partyGame!.mini!.match as MatchState<TankGame>;
    expect((await match()).id).toBe("tankview");
    const world = page.locator(".match-world");
    await expect(world).toHaveAttribute("data-renderer", "unity");
    await expect(world).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity/);
    await expect(page.locator(".unity-match")).toHaveClass(/is-shown/);
    // Unity reports its camera heading; the stick then drives where the camera looks.
    await expect(world).toHaveAttribute("data-yaw", /^-?\d/, { timeout: 30000 });
    const own = async () => (await match()).players.find(p => p.id === session.ids[0])!.input;
    const forward = async (x: number, y: number) => { const yaw = Number(await world.getAttribute("data-yaw")); return (x * Math.sin(yaw) - y * Math.cos(yaw)) / (Math.hypot(x, y) || 1); };
    // Unity's own HUD takes over: the app keeps only its menu and sound toggle; touches reach the Unity frame.
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    // The software-rendered test browser may stall while Unity loads the scene; the app's socket then reconnects.
    await expect(page.locator(".party-connection")).toHaveCount(0, { timeout: 30000 });
    // Unity counts 3-2-1 itself (the app's countdown is hidden): wait for the room's start signal.
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time, { timeout: 15000 }).toBeGreaterThan(300);
    await expect(page.getByRole("group", { name: "Bewegungsstick" })).toHaveCount(0);
    await expect(page.locator(".match-hud__info")).toBeHidden();
    await expect(page.getByRole("button", { name: /Ton (aus|ein)schalten/ })).toBeVisible();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    // Own tank alive (controls shown), then push Unity's stick up: the room gets "where the camera looks".
    await expect.poll(async () => (await match()).game.tanks[session.ids[0]]?.alive ?? false, { timeout: 10000 }).toBe(true);
    await page.waitForTimeout(500);
    await touch("touchStart", [[80, 740]]);
    for (const dy of [15, 30, 45, 60]) await touch("touchMove", [[80, 740 - dy]]);
    await expect.poll(async () => { const input = await own(); return forward(input.x, input.y); }, { timeout: 5000 }).toBeGreaterThan(.9);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: info.outputPath(`unity-tanks-${view.split(" ")[0]}.png`) });
    await touch("touchEnd", []);
    await expect.poll(async () => { const input = await own(); return Math.hypot(input.x, input.y); }, { timeout: 5000 }).toBeLessThan(.1);
    // Drag in Unity's aim zone and release: the room registers the shot.
    await touch("touchStart", [[300, 700]]);
    for (const dy of [20, 40, 60]) await touch("touchMove", [[300, 700 - dy]]);
    await page.waitForTimeout(150);
    await touch("touchEnd", []);
    await expect.poll(async () => (await match()).game.tanks[session.ids[0]]?.lastShot ?? 0, { timeout: 5000 }).toBeGreaterThan(0);
    await session.action({ type: "finish" }, session.ids[1]);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible({ timeout: 20000 });
    await expect(page.locator(".unity-match")).not.toHaveClass(/is-shown/);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

// The ring games in Unity: stick and action button of Unity's HUD reach the room.
for (const [miniId, name, action] of [["sumo", "Sumo Smash", "Stoß"], ["bumpercars", "Bumper Mayhem", "Turbo"]] as const) test(`${name} mit Unity-Darstellung: Unity-HUD steuert den Raum`, async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId });
  try {
    await expect(page.getByRole("group", { name: "Variante" }).getByRole("button", { name: "Unity", exact: true })).toHaveAttribute("aria-pressed", "true");
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    // The software-rendered test browser may stall while Unity loads the scene; the app's socket then reconnects.
    await expect(page.locator(".party-connection")).toHaveCount(0, { timeout: 30000 });
    // Unity counts 3-2-1 itself (the app's countdown is hidden): wait for the room's start signal.
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time, { timeout: 15000 }).toBeGreaterThan(300);
    const fighter = async () => (await session.state()).partyGame!.mini!.match!.game as { fighters: Record<string, { actionAt: number }> };
    const own = async () => (await session.state()).partyGame!.mini!.match!.players.find(p => p.id === session.ids[0])!.input;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    await page.waitForTimeout(800);
    await touch("touchStart", [[80, 740]]);
    for (const dx of [15, 30, 45, 60]) await touch("touchMove", [[80 + dx, 740]]);
    await expect.poll(async () => { const input = await own(); return Math.hypot(input.x, input.y); }, { timeout: 5000 }).toBeGreaterThan(.7);
    await page.screenshot({ path: info.outputPath(`unity-${miniId}.png`) });
    await touch("touchEnd", []);
    // Action button bottom right (Unity HUD): the room starts the dash/turbo.
    // (The stick may have walked the fighter off the ring; the room then ignores the shove, so count the tap itself.)
    const taps = async () => (await session.state()).partyGame!.mini!.match!.players.find(p => p.id === session.ids[0])!.usedA;
    const before = await taps();
    await touch("touchStart", [[330, 780]]); await page.waitForTimeout(120); await touch("touchEnd", []);
    await expect.poll(taps, { timeout: 5000 }).toBeGreaterThan(before);
    void fighter;
    expect(errors).toEqual([]);
    expect(await page.locator(".unity-match").getAttribute("class")).toContain("is-shown");
    void action;
  } finally { session.close(); }
});

// Bomb Arena and Schneeballschlacht in Unity: Unity's buttons reach the room (bomb, throw/form).
for (const [miniId, name, key] of [["bombs", "Bomb Arena", "bombs"], ["snowball", "Schneeballschlacht", "players"]] as const) test(`${name} mit Unity-Darstellung: Unity-HUD steuert den Raum`, async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId });
  try {
    await expect(page.getByRole("group", { name: "Variante" }).getByRole("button", { name: "Unity", exact: true })).toHaveAttribute("aria-pressed", "true");
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    // The software-rendered test browser may stall while Unity loads the scene; the app's socket then reconnects.
    await expect(page.locator(".party-connection")).toHaveCount(0, { timeout: 30000 });
    // Unity counts 3-2-1 itself (the app's countdown is hidden): wait for the room's start signal.
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time, { timeout: 15000 }).toBeGreaterThan(300);
    const own = async () => (await session.state()).partyGame!.mini!.match!.players.find(p => p.id === session.ids[0])!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    await page.waitForTimeout(800);
    await touch("touchStart", [[80, 740]]);
    for (const dy of [15, 30, 45, 60]) await touch("touchMove", [[80, 740 - dy]]);
    await expect.poll(async () => { const input = (await own()).input; return Math.hypot(input.x, input.y); }, { timeout: 5000 }).toBeGreaterThan(.7);
    await page.screenshot({ path: info.outputPath(`unity-${miniId}.png`) });
    await touch("touchEnd", []);
    // Main button bottom right: bomb or throw; the room counts the tap.
    const before = (await own()).usedA;
    await touch("touchStart", [[330, 780]]); await page.waitForTimeout(120); await touch("touchEnd", []);
    await expect.poll(async () => (await own()).usedA, { timeout: 5000 }).toBeGreaterThan(before);
    if (miniId === "snowball") {
      // Dragging on the right half aims (the room sees the aim while held), releasing throws.
      const dragBefore = (await own()).usedA;
      await touch("touchStart", [[300, 700]]);
      for (const dx of [15, 30, 45, 60]) await touch("touchMove", [[300 + dx, 700]]);
      await expect.poll(async () => { const input = (await own()).input; return Math.hypot(input.ax, input.ay); }, { timeout: 5000 }).toBeGreaterThan(.7);
      await touch("touchEnd", []);
      await expect.poll(async () => (await own()).usedA, { timeout: 5000 }).toBeGreaterThan(dragBefore);
    }
    expect(errors).toEqual([]);
    void key;
  } finally { session.close(); }
});

// Super Schulterkampf in Unity, held sideways: in portrait the Unity frame turns by 90° with the match stage
// (a landscape point (x, y) lies at (390 − y, x) on the screen); stick, attack and jump reach the room.
test("Super Schulterkampf mit Unity-Darstellung: quer gedreht, Unity-HUD steuert den Raum", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "schulterkampf" });
  try {
    await expect(page.getByRole("group", { name: "Variante" }).getByRole("button", { name: "Unity", exact: true })).toHaveAttribute("aria-pressed", "true");
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    await expect(page.locator(".party-connection")).toHaveCount(0, { timeout: 30000 });
    // The frame renders in landscape although the phone is held upright.
    await expect(page.locator(".unity-match")).toHaveClass(/is-landscape/);
    const frame = page.frames().find(f => f.url().includes("spiel=online"))!;
    expect(await frame.evaluate(() => [innerWidth, innerHeight])).toEqual([844, 390]);
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time, { timeout: 15000 }).toBeGreaterThan(300);
    const own = async () => (await session.state()).partyGame!.mini!.match!.players.find(p => p.id === session.ids[0])!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    const screen = (x: number, y: number): [number, number] => [390 - y, x];
    await page.waitForTimeout(800);
    // Two thumbs in the rotated Unity frame. Check the move the room actually executed.
    const action = async () => ((await session.state()).partyGame!.mini!.match!.game as FightGame).players[session.ids[0]].act;
    for (const [direction, button, move] of [[1, screen(...unityFightKey("up")), "blockLow"], [-1, screen(...unityFightKey("main")), "up"]] as const) {
      await touch("touchStart", [screen(150, 260)]);
      for (const step of [20, 40, 60]) await touch("touchMove", [screen(150, 260 + direction * step)]);
      await expect.poll(async () => (await own()).input.y * direction, { timeout: 5000 }).toBeGreaterThan(.6);
      await touch("touchStart", [screen(150, 260 + direction * 60), button]);
      await expect.poll(action, { timeout: 5000, intervals: [40, 60, 90] }).toBe(move);
      await touch("touchEnd", []);
      await expect.poll(action).toBe("");
    }
    // Stick to the right (landscape): the room gets x > 0.
    await touch("touchStart", [screen(150, 300)]);
    for (const dx of [15, 30, 45, 60]) await touch("touchMove", [screen(150 + dx, 300)]);
    await expect.poll(async () => (await own()).input.x, { timeout: 5000 }).toBeGreaterThan(.7);
    await touch("touchEnd", []);
    await page.screenshot({ path: info.outputPath("unity-schulterkampf.png") });
    // Attack (big button in the corner) and jump (left of it) are counted by the room.
    const before = await own();
    await touch("touchStart", [screen(...unityFightKey("main"))]); await page.waitForTimeout(120); await touch("touchEnd", []);
    await expect.poll(async () => (await own()).usedA, { timeout: 5000 }).toBeGreaterThan(before.usedA);
    await touch("touchStart", [screen(...unityFightKey("left"))]); await page.waitForTimeout(120); await touch("touchEnd", []);
    await expect.poll(async () => (await own()).usedN, { timeout: 5000 }).toBeGreaterThan(before.usedN);
    // Rejoin the same ongoing fight. Losing Unity must still leave a controllable character.
    const time = (await session.state()).partyGame!.mini!.match!.time;
    await page.reload();
    await expect(page.locator(".match-game--schulterkampf")).toHaveClass(/is-unity-hud/, { timeout: 150000 });
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time).toBeGreaterThan(time);
    const rejoined = page.frames().find(f => f.url().includes("spiel=online"))!;
    await rejoined.evaluate(() => (document.getElementById("unity-canvas") as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
    await expect(page.locator(".match-game")).not.toHaveClass(/is-unity/);
    const attackCount = (await own()).usedA;
    await page.getByRole("button", { name: "Angriff", exact: true }).tap();
    await expect.poll(async () => (await own()).usedA).toBeGreaterThan(attackCount);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

// Golden Kombat in Unity, held sideways like Super Schulterkampf: the faction card, then stick, Angriff and Block
// from Unity's own HUD reach the room (a landscape point (x, y) lies at (390 − y, x) on the screen).
test("Golden Kombat mit Unity-Darstellung: Fraktion wählen, Unity-HUD steuert den Raum", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "golden-kombat");
  try {
    await expect(page.getByRole("group", { name: "Variante" }).getByRole("button", { name: "Unity", exact: true })).toHaveAttribute("aria-pressed", "true");
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    await expect(page.locator(".party-connection")).toHaveCount(0, { timeout: 30000 });
    await expect(page.locator(".unity-match")).toHaveClass(/is-landscape/);
    const game = async () => (await session.state()).partyGame!.mini!.match!.game as { phase: string; players: Record<string, { faction: string }> };
    const own = async () => (await session.state()).partyGame!.mini!.match!.players.find(p => p.id === session.ids[0])!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchEnd", points: [number, number][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    const move = (points: [number, number][]) => cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    const screen = (x: number, y: number): [number, number] => [390 - y, x];
    const tap = async (x: number, y: number) => { await touch("touchStart", [screen(x, y)]); await page.waitForTimeout(120); await touch("touchEnd", []); };
    // Unity displays the cards during its countdown. The room is already in "select" then,
    // but PickFaction only accepts input after the start signal. Wait for the match clock.
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time, { timeout: 15000 }).toBeGreaterThan(300);
    await expect.poll(async () => (await game()).phase, { timeout: 30000 }).toBe("select");
    await tap(285, 195);
    await expect.poll(async () => (await game()).players[session.ids[0]].faction, { timeout: 8000 }).toBe("garde");
    // The other side picks by time; then VS, round call and the fight.
    await expect.poll(async () => (await game()).phase, { timeout: 40000 }).toBe("fight");
    await touch("touchStart", [screen(150, 300)]);
    for (const dx of [15, 30, 45, 60]) await move([screen(150 + dx, 300)]);
    await expect.poll(async () => (await own()).input.x, { timeout: 5000 }).toBeGreaterThan(.7);
    await page.screenshot({ path: info.outputPath("unity-golden-kombat.png") });
    await touch("touchEnd", []);
    const before = await own();
    await tap(...unityFightKey("main"));
    await expect.poll(async () => (await own()).usedA, { timeout: 5000 }).toBeGreaterThan(before.usedA);
    await tap(...unityFightKey("up"));
    await expect.poll(async () => (await own()).usedN, { timeout: 5000 }).toBeGreaterThan(before.usedN);
    await tap(...unityFightKey("left"));
    await expect.poll(async () => (await own()).input.n, { timeout: 5000 }).toBe(6);
    await tap(...unityFightKey("diag"));
    await expect.poll(async () => (await own()).input.n, { timeout: 5000 }).toBe(5);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

// Figures with fixed skills skip the choice of a faction; the ones the app assembles itself come from files (LabFigures.cs).
test("Golden Kombat mit Unity-Darstellung: feste Fraktionen ohne Auswahl, MC Goldie als eigene Figur", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [], files: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { const file = r.url().match(/models\/lab\/(\w+)\.glb/)?.[1]; if (file && r.ok()) files.push(file); });
  const session = await onlineSession(page, false, ["rig_max", "rig_mc_goldie"], false, "golden-kombat");
  try {
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    const game = async () => (await session.state()).partyGame!.mini!.match!.game as { phase: string; players: Record<string, { faction: string }> };
    await expect.poll(async () => (await game()).phase, { timeout: 20000 }).toBe("fight");
    const { players } = await game();
    expect(session.ids.map(id => players[id].faction)).toEqual(["garde", "schatten"]);
    await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    expect(files).toContain("unity_mc_goldie");
    await page.waitForTimeout(1500);
    await page.screenshot({ path: info.outputPath("golden-kombat-unity-figuren.png") });
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

// Floor is Lava in Unity (3rd person by default): stick, jump ("a") and the dive command reach the room.
test("Floor is Lava mit Unity-Darstellung: Springen und Hechten aus dem Unity-HUD", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "lava" });
  try {
    await expect(page.getByRole("group", { name: "Variante" }).getByRole("button", { name: "Unity", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("group", { name: "Ansicht" }).getByRole("button", { name: /3rd Person/ })).toHaveAttribute("aria-pressed", "true");
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    // The software-rendered test browser may stall while Unity loads the scene; the app's socket then reconnects.
    await expect(page.locator(".party-connection")).toHaveCount(0, { timeout: 30000 });
    // Unity counts 3-2-1 itself (the app's countdown is hidden): wait for the room's start signal.
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time, { timeout: 15000 }).toBeGreaterThan(300);
    const own = async () => (await session.state()).partyGame!.mini!.match!.players.find(p => p.id === session.ids[0])!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    // Unity shows its buttons only while the own runner is in play: not between rounds and not after a fall
    // (standing still, that takes about three seconds). The software-rendered test browser draws Unity at a few
    // frames per second, so a touch is repeated until the room has it; the room counts every tap Unity sends.
    const tapUntil = (point: [number, number], count: () => Promise<number>) => expect(async () => {
      const start = await count();
      await touch("touchStart", [point]); await page.waitForTimeout(80); await touch("touchEnd", []);
      await expect.poll(count, { timeout: 1500 }).toBeGreaterThan(start);
    }).toPass({ timeout: 30000 });
    await expect(async () => {
      await touch("touchStart", [[80, 740]]);
      for (const dy of [15, 30, 45, 60]) await touch("touchMove", [[80, 740 - dy]]);
      try { await expect.poll(async () => { const input = (await own()).input; return Math.hypot(input.x, input.y); }, { timeout: 1500 }).toBeGreaterThan(.5); }
      finally { await page.screenshot({ path: info.outputPath("unity-lava.png") }); await touch("touchEnd", []); }
    }).toPass({ timeout: 30000 });
    // Jump above, dive (a game command, sent with the stick of the same moment) bottom right.
    await tapUntil([330, 682], async () => (await own()).usedA);
    await tapUntil([330, 780], async () => (await own()).usedN);
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

// Parcours run and final in Unity (3rd person): stick, jump, dive and "Ducken" held reach the room.
for (const [miniId, name] of [["tuerenlotto", "Türenlotto"], ["standhaft", "Standhaft"]] as const) test(`${name} mit Unity-Darstellung: Unity-HUD steuert den Lauf`, async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId });
  let walking: ReturnType<typeof setInterval> | undefined;
  try {
    await expect(page.getByRole("group", { name: "Variante" }).getByRole("button", { name: "Unity", exact: true })).toHaveAttribute("aria-pressed", "true");
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    // The final is decided (and the room takes no more input) as soon as one racer is left. The second player
    // therefore walks right at the start to the corner no bar reaches (its trapdoor opens only after 12 seconds),
    // ducked to pass under the high bar resting in between.
    let seq = 0;
    const walk = async () => {
      const { x, z } = ((await session.state()).partyGame!.mini!.match as MatchState<ParcoursGame>).game.racers[session.ids[1]];
      const towards = (distance: number) => Math.max(-1, Math.min(1, distance / 2));
      await session.control(session.ids[1], { ...NEUTRAL_MATCH_INPUT, x: towards(-5.3 - x), y: -towards(10.3 - z), hb: true }, ++seq);
    };
    // The room rejects input before the start signal: just try again.
    walking = miniId === "standhaft" ? setInterval(() => void walk().catch(() => undefined), 200) : undefined;
    await expect(page.locator(".match-world")).toHaveAttribute("data-ready", "true", { timeout: 150000 });
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 30000 });
    // The software-rendered test browser may stall while Unity loads the scene; the app's socket then reconnects.
    await expect(page.locator(".party-connection")).toHaveCount(0, { timeout: 30000 });
    // Unity counts 3-2-1 itself (the app's countdown is hidden): wait for the room's start signal.
    await expect.poll(async () => (await session.state()).partyGame!.mini!.match!.time, { timeout: 15000 }).toBeGreaterThan(300);
    const own = async () => (await session.state()).partyGame!.mini!.match!.players.find(p => p.id === session.ids[0])!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
    // Unity draws at a few frames per second in the test browser: a touch is repeated until the room has it.
    const tapUntil = (point: [number, number], count: () => Promise<number>) => expect(async () => {
      const start = await count();
      await touch("touchStart", [point]); await page.waitForTimeout(80); await touch("touchEnd", []);
      await expect.poll(count, { timeout: 1500, intervals: [100] }).toBeGreaterThan(start);
    }).toPass({ timeout: 30000 });
    // Buttons: dive and jump above, "Festhalten" and "Ducken" below. The order keeps the own racer on the final's
    // platform: first what works on the spot while the bars rest, then the dive from the start place towards the
    // middle, the stick last (held, it runs the racer into the bars, and a dive from there leads over the edge).
    await expect(async () => {
      await touch("touchStart", [[328, 790]]);
      try { await expect.poll(async () => (await own()).input.hb, { timeout: 1500, intervals: [100] }).toBe(true); }
      finally { await touch("touchEnd", []); }
    }).toPass({ timeout: 30000 });
    await expect.poll(async () => (await own()).input.hb, { timeout: 5000, intervals: [100] }).toBe(false);
    await tapUntil([328, 692], async () => (await own()).usedA);
    await tapUntil([230, 692], async () => (await own()).usedB);
    // Stick up: along the course (−y in the room's field) in a run; in the final the camera starts behind the
    // racer facing the middle, so there only the length counts.
    await expect(async () => {
      await touch("touchStart", [[80, 740]]);
      for (const dy of [15, 30, 45, 60]) await touch("touchMove", [[80, 740 - dy]]);
      try {
        await expect.poll(async () => { const input = (await own()).input; return miniId === "standhaft" ? -Math.hypot(input.x, input.y) : input.y; }, { timeout: 1500, intervals: [100] }).toBeLessThan(-.4);
      } finally { await page.screenshot({ path: info.outputPath(`unity-${miniId}.png`) }); await touch("touchEnd", []); }
    }).toPass({ timeout: 30000 });
    expect(errors).toEqual([]);
  } finally { clearInterval(walking); session.close(); }
});

// The room starts only once Unity has loaded on every phone: the intro says for whom it waits.
test("Unity-Darstellung: Der Start wartet, bis Unity auf jedem Handy geladen ist", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "sumo" });
  try {
    // This phone still loads the Unity build and tells the room; everyone is ready, the intro still waits.
    await expect.poll(async () => (await session.state()).partyGame!.mini!.loading ?? []).toContain(session.ids[0]);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await expect(page.getByRole("status").filter({ hasText: "Das Spiel lädt noch bei: dir" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Übungsrunde für alle starten", exact: true })).toBeDisabled();
    expect((await session.state()).partyGame!.phase).toBe("mini-intro");
    await page.screenshot({ path: info.outputPath("unity-loading-wait.png") });
    // Unity is ready here: the minigame starts by itself with the normal countdown.
    await unityLoaded(page);
    await expect.poll(async () => (await session.state()).partyGame!.phase, { timeout: 30000 }).toBe("mini-play");
    expect((await session.state()).partyGame!.mini!.loading).toBeUndefined();
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

// Phones drop the WebGL context under memory pressure or after the background; Unity stays black then.
// The match continues at once in the web view, the frame loads again for the next match.
test("Unity-Darstellung: Verlorener WebGL-Kontext wechselt sofort zur Web-Darstellung und lädt Unity neu", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "sumo" });
  try {
    await unityLoaded(page);
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, session.ids[1]);
    await matchStarted(page);
    await expect(page.locator(".match-game")).toHaveClass(/is-unity-hud/, { timeout: 150000 });
    const frame = page.frames().find(f => f.url().includes("spiel=online"))!;
    await frame.evaluate(() => (document.getElementById("unity-canvas") as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
    // Web view right away, the app's controls are back.
    await expect(page.locator(".match-game")).not.toHaveClass(/is-unity/, { timeout: 5000 });
    await expect(page.locator(".match-controls")).toBeVisible();
    await expect(page.locator(".unity-match")).not.toHaveClass(/is-shown/);
    // The hidden frame starts again and is ready for the next Unity match.
    await expect.poll(() => page.frames().find(f => f.url().includes("spiel=online"))?.evaluate(() => !!(window as unknown as { gsgUnity?: unknown }).gsgUnity).catch(() => false), { timeout: 150000 }).toBe(true);
    expect((await session.state()).partyGame!.phase).toBe("mini-play");
    await page.screenshot({ path: info.outputPath("unity-context-lost.png") });
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

// On the board the build already lands in the browser cache and the engine starts hidden and parks (warm start),
// so the first Unity minigame neither downloads nor boots during the intro.
test("Unity-Darstellung: Brettphase lädt den Unity-Build vorab und parkt die Engine", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(120000);
  const fetched = new Set<string>();
  page.on("requestfinished", r => { const m = /\/unity\/spiele\/Build\/[^/]+\.(loader\.js|framework\.js\.unityweb|wasm\.unityweb|data\.unityweb)$/.exec(r.url()); if (m) fetched.add(m[1]); });
  const session = await onlineSession(page);
  try {
    expect(["turn", "moving", "path"]).toContain((await session.state()).partyGame!.phase);
    await expect.poll(() => fetched.size, { timeout: 60000 }).toBe(4);
    // Warm start: the hidden match frame boots from the cache, reports ready and parks its main loop.
    const parked = () => page.frames().find(f => f.url().includes("spiel=online"))?.evaluate(() => (window as unknown as { gsgParked?: boolean }).gsgParked === true).catch(() => false) ?? false;
    await expect.poll(parked, { timeout: 90000 }).toBe(true);
    await expect(page.locator(".unity-match")).not.toHaveClass(/is-shown/);
    expect(["turn", "moving", "path", "trophy", "supply", "shop", "gift", "duel", "summary"]).toContain((await session.state()).partyGame!.phase);
    await page.screenshot({ path: info.outputPath("unity-warm-board.png") });
  } finally { session.close(); }
});

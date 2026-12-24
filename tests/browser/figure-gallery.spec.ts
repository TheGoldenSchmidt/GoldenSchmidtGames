import { test, expect } from "@playwright/test";
import { loginTestOwner } from "./account-session";

test("Figurengalerie: nur über die Schatztruhe für Entwicklung, Figuren, Animationen und Rückkehr", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const chest = page.getByRole("button", { name: "Figurengalerie öffnen" });

  // Guests see the painting only; the chest is no control for them.
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Lokal spielen/ })).toBeVisible();
  await expect(chest).toHaveCount(0);

  await loginTestOwner(page.request);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "GoldenSchmidtGames", exact: true })).toBeVisible();
  // The touch area lies on the painted chest: right half of the island, below the crest.
  const island = (await page.locator(".expedition-island").boundingBox())!, spot = (await chest.boundingBox())!;
  expect(spot.width).toBeGreaterThanOrEqual(44);
  expect(spot.height).toBeGreaterThanOrEqual(44);
  expect(spot.x).toBeGreaterThan(island.x + island.width * .5);
  expect(spot.x + spot.width).toBeLessThanOrEqual(island.x + island.width + 1);
  await chest.tap();

  await expect(page.getByRole("heading", { name: "Figurengalerie", exact: true })).toBeVisible();
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ });
  await expect(stage).toHaveAttribute("data-webgl", "ready");
  await expect(stage).toHaveAttribute("data-character", "rig_mc_goldie");
  await expect(stage).toHaveAttribute("data-loop", "idle");
  await expect.poll(async () => Number(await stage.getAttribute("data-frames"))).toBeGreaterThan(5);
  const picks = page.getByRole("group", { name: "Figur wählen" }).getByRole("button");
  // The test owner is an admin: the drafts include The Hot Mili (developers do not see her, see below).
  await expect(picks).toHaveCount(13);
  await expect(page.getByRole("group", { name: "Eigene Figuren" }).getByRole("button").first()).toHaveAccessibleName("MC Goldie");
  await expect(page.getByRole("group", { name: "Eigene Figuren" }).getByRole("button").nth(1)).toHaveAccessibleName("Lil Schmidt");
  await expect(page.getByRole("group", { name: "Entwürfe" }).getByRole("button")).toHaveText(["TheGoldenSchmidt (neu)", "Wikinger Max (neu)", "Krösus", "Lil Schmidt (Claude)", "Wikinger Max (Claude)", "Wikinger Max (Q-Kopf)", "The Hot Mili"]);
  await expect(page.getByRole("group", { name: "Eigene Figuren" }).getByRole("button")).toHaveCount(6);
  await expect(page.getByRole("button", { name: "MC Goldie" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", {name: "TheGoldenSchmidt", exact: true}).tap();
  await expect(stage).toHaveAttribute("data-character", "rig_sonnenschmied");
  await expect(page.locator(".figure-clip")).toHaveCount(14);
  for (const [label, loop] of [["Schieben", "push"], ["Tanzen", "dance"]]) {
    await page.getByRole("button", { name: new RegExp("^" + label) }).tap();
    await expect(stage).toHaveAttribute("data-loop", loop);
  }
  for (const [label, shot] of [["Hechten", "dash"], ["Treffer", "hit"], ["Jubeln", "cheer"]]) {
    await page.getByRole("button", { name: new RegExp("^" + label) }).tap();
    await expect(stage).toHaveAttribute("data-shot", shot);
  }
  await page.getByRole("button", {name: /^Sonnenwürfel zeigen/}).tap();
  await expect(stage).toHaveAttribute("data-shot", "present");
  await page.getByRole("button", {name: "MC Goldie",exact:true}).tap();
  await expect(stage).toHaveAttribute("data-character","rig_mc_goldie");
  // Zoom: buttons step towards the face, two fingers pinch.
  const zoomIn = page.getByRole("button", { name: "Heranzoomen" }), zoomOut = page.getByRole("button", { name: "Herauszoomen" });
  await expect(stage).toHaveAttribute("data-zoom", "1.00");
  await expect(zoomOut).toBeDisabled();
  await zoomIn.tap();
  await expect(stage).toHaveAttribute("data-zoom", "1.80");
  await zoomOut.tap();
  await expect(stage).toHaveAttribute("data-zoom", "1.00");
  const box = (await stage.boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2, cdp = await page.context().newCDPSession(page);
  const fingers = (type: "touchStart" | "touchMove" | "touchEnd", apart: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ id: 1, x: cx - apart, y: cy }, { id: 2, x: cx + apart, y: cy }] });
  await fingers("touchStart", 30);
  for (const apart of [45, 60, 75, 90]) await fingers("touchMove", apart);
  await fingers("touchEnd", 0);
  await expect.poll(async () => Number(await stage.getAttribute("data-zoom"))).toBeCloseTo(3, 1);
  await page.screenshot({ path: info.outputPath("galerie-zoom.png") });
  await zoomOut.tap(); await zoomOut.tap();
  await expect(stage).toHaveAttribute("data-zoom", "1.00");
  await expect(zoomOut).toBeDisabled();
  // All clips of anims.glb are listed with their length and can be played.
  await expect(page.locator(".figure-clip")).toHaveCount(23);
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(0);
  await expect(page.locator(".figure-facts")).toContainText("Knochen");
  await expect(page.locator(".figure-facts")).toContainText("Goldkette mit G");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("galerie-mc-goldie.png") });

  await page.getByRole("button", { name: "Lil Schmidt", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-character", "rig_lil_schmidt");
  await expect(page.locator(".figure-facts")).toContainText("Goldkette mit £");
  await page.getByRole("button", { name: /^Tanzen/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "dance");
  await expect(page.getByRole("button", { name: /^Tanzen/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status")).toContainText("Tanzen");
  // A one-shot plays once, then the figure returns to the chosen loop.
  await page.getByRole("button", { name: /^Treffer/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "hit");
  await expect(page.getByRole("status")).toContainText("Treffer");
  await expect(stage).toHaveAttribute("data-shot", "", { timeout: 8000 });
  await expect(page.getByRole("status")).toContainText("Tanzen");
  // Paused, a one-shot does not end.
  await page.getByRole("button", { name: "Pause", exact: true }).tap();
  await page.getByRole("button", { name: /^Jubeln/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "cheer");
  await page.waitForTimeout(2500);
  await expect(stage).toHaveAttribute("data-shot", "cheer");
  await page.getByRole("button", { name: "Weiter", exact: true }).tap();
  await page.getByRole("button", { name: "Viertel Tempo" }).tap();
  await expect(page.getByRole("button", { name: "Viertel Tempo" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Blau" }).tap();
  await expect(page.getByRole("button", { name: "Blau" })).toHaveAttribute("aria-pressed", "true");
  await expect(stage).toHaveAttribute("data-character", "rig_lil_schmidt");
  await page.getByRole("button", { name: "Kiki Komet" }).tap();
  await expect(stage).toHaveAttribute("data-character", "rig_kiki_komet");
  await expect(page.locator(".figure-facts")).toContainText("Eigener Entwurf");
  // Own model: only its own clips (from max_hornhelm.glb); a running state it lacks falls back to standing.
  await page.getByRole("button", { name: "Normales Tempo" }).tap();
  await page.getByRole("button", { name: "Wikinger Max", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-character", "rig_max");
  await expect(stage).toHaveAttribute("data-loop", "idle");
  await expect(page.locator(".figure-clip strong")).toHaveText(["Stehen", "Laufen", "In der Luft", "Springen", "Absprung", "Landung", "Schlagen", "Hintern zeigen"]);
  // The model's own clips (Codex) have no taunt: listed, but greyed out.
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Hintern zeigen/ })).toBeDisabled();
  await expect(page.locator(".figure-card").first()).toContainText("max_hornhelm.glb");
  await expect(page.locator(".figure-facts")).toContainText("27 Knochen");
  // Own models name their bones: the prototype skeleton with floor bone, three spine bones, thumb and fingers.
  for (const bone of ["Root", "UpperChest", "ThumbL", "FingersR"]) await expect(page.locator(".figure-bones")).toContainText(bone);
  await expect(page.locator(".figure-facts")).toContainText("Feste Farbpalette");
  await page.getByRole("button", { name: /^Laufen/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "jog");
  await page.getByRole("button", { name: /^Springen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "jump");
  await expect(page.getByRole("status")).toContainText("Springen");
  await expect(stage).toHaveAttribute("data-shot", "", { timeout: 5000 });
  await page.getByRole("button", { name: /^Schlagen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "punch");
  await page.screenshot({ path: info.outputPath("galerie-max.png") });

  // Prototype figure: animation styles to compare. Codex (the model's clips) first; Claude has the same clips.
  const styles = page.getByRole("group", { name: "Animationsstil" });
  await expect(styles.getByRole("button")).toHaveText(["Codex", "Claude", "Quaternius"]);
  await expect(styles.getByRole("button", { name: "Codex" })).toHaveAttribute("aria-pressed", "true");
  await expect(stage).toHaveAttribute("data-style", "codex");
  await styles.getByRole("button", { name: "Claude" }).tap();
  await expect(stage).toHaveAttribute("data-style", "claude");
  await expect(styles.getByRole("button", { name: "Claude" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".figure-clip strong")).toHaveText(["Stehen", "Laufen", "In der Luft", "Springen", "Absprung", "Landung", "Schlagen", "Hintern zeigen"]);
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(0);
  await expect(page.locator(".figure-card").first()).toContainText("lab/max_hornhelm.claude.glb");
  await expect(stage).toHaveAttribute("data-loop", "jog");
  await expect(page.getByRole("status")).toContainText("Laufen, Stil Claude");
  await page.getByRole("button", { name: /^Springen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "jump");
  await expect(stage).toHaveAttribute("data-shot", "", { timeout: 5000 });
  await page.screenshot({ path: info.outputPath("galerie-max-claude.png") });
  // Taunt: turn round, bottom to the viewer, turn back; then the loop goes on.
  await page.getByRole("button", { name: /^Hintern zeigen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "taunt");
  await expect(page.getByRole("status")).toContainText("Hintern zeigen, Stil Claude");
  await page.waitForTimeout(1300);
  await page.screenshot({ path: info.outputPath("galerie-max-hintern.png") });
  await expect(stage).toHaveAttribute("data-shot", "", { timeout: 6000 });
  await expect(stage).toHaveAttribute("data-loop", "jog");
  // Quaternius: every game state of the shared clips, transferred onto Max's skeleton.
  await styles.getByRole("button", { name: "Quaternius" }).tap();
  await expect(stage).toHaveAttribute("data-style", "quaternius");
  await expect(page.locator(".figure-clip")).toHaveCount(23);
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(0);
  await expect(stage).toHaveAttribute("data-loop", "jog");
  await page.getByRole("button", { name: /^Hochziehen/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "climb");
  await page.getByRole("button", { name: /^Rollen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "roll");
  await expect(page.getByRole("status")).toContainText("Rollen, Stil Quaternius");
  await page.screenshot({ path: info.outputPath("galerie-max-quaternius.png") });
  // Back to Codex: climbing is not among its clips, so Max stands; other figures have no styles.
  await styles.getByRole("button", { name: "Codex" }).tap();
  await expect(stage).toHaveAttribute("data-style", "codex");
  await expect(stage).toHaveAttribute("data-loop", "idle");
  // Design variant by Claude: loads on first pick, same skeleton and styles, gallery only.
  await page.getByRole("button", { name: "Wikinger Max (Claude)" }).tap();
  await expect(stage).toHaveAttribute("data-character", "lab_max_claude", { timeout: 20000 });
  await expect(page.getByRole("button", { name: "Wikinger Max (Claude)" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".figure-facts")).toContainText("Nur in dieser Galerie");
  await expect(page.locator(".figure-facts")).toContainText("Eigener Entwurf von Claude");
  await expect(page.locator(".figure-facts")).toContainText("27 Knochen");
  await expect(styles.getByRole("button")).toHaveText(["Codex", "Claude", "Quaternius"]);
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(1);
  await page.getByRole("button", { name: /^Schlagen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "punch");
  await styles.getByRole("button", { name: "Quaternius" }).tap();
  await expect(stage).toHaveAttribute("data-style", "quaternius");
  await expect(stage).toHaveAttribute("data-character", "lab_max_claude");
  await page.getByRole("button", { name: /^Jubeln/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "cheer");
  await page.screenshot({ path: info.outputPath("galerie-max-entwurf-claude.png") });
  // Same design with the reshaped Quaternius head: the style stays, the licence of the head is named.
  await page.getByRole("button", { name: "Wikinger Max (Q-Kopf)" }).tap();
  await expect(stage).toHaveAttribute("data-character", "lab_max_q", { timeout: 20000 });
  await expect(stage).toHaveAttribute("data-style", "quaternius");
  await expect(page.locator(".figure-facts")).toContainText("Kopf aus Universal Base Characters von Quaternius (CC0)");
  await expect(page.locator(".figure-facts")).toContainText("27 Knochen");
  await expect(styles.getByRole("button")).toHaveText(["Codex", "Claude", "Quaternius"]);
  await page.getByRole("button", { name: /^Jubeln/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "cheer");
  await page.screenshot({ path: info.outputPath("galerie-max-quaternius-kopf.png") });
  // Closest zoom shows the face.
  for (let tap = 0; tap < 4; tap++) await zoomIn.tap();
  await expect(stage).toHaveAttribute("data-zoom", "6.00");
  await expect(zoomIn).toBeDisabled();
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("galerie-zoom-gesicht.png") });
  for (let tap = 0; tap < 3; tap++) await zoomOut.tap();
  await expect(stage).toHaveAttribute("data-zoom", "1.00");
  // The Hot Mili (admins only): Codex' body on the prototype skeleton with breast bones, Claude's clips, Quaternius transferred.
  // Files with embedded images must load without blob: URLs (the CSP blocks them, the figure would stay white).
  const blocked: string[] = [];
  page.on("console", message => { if (/Content Security Policy/i.test(message.text())) blocked.push(message.text()); });
  // The chosen style goes along: Mili's own Quaternius file loads (not Max's).
  const miliStyle = page.waitForResponse(response => response.url().includes("/models/lab/mili.quaternius.glb"));
  await page.getByRole("button", { name: "The Hot Mili" }).tap();
  await expect(stage).toHaveAttribute("data-character", "lab_mili", { timeout: 20000 });
  await miliStyle;
  await expect(stage).toHaveAttribute("data-style", "quaternius", { timeout: 20000 });
  await expect(page.locator(".figure-clip")).toHaveCount(23);
  await expect(page.locator(".figure-facts")).toContainText("Nur für Admins: in dieser Galerie und in der Figurenwahl der Spiele, auch in Unity");
  await expect(page.locator(".figure-facts")).toContainText("Codex’ Fassung");
  await expect(page.locator(".figure-facts")).toContainText("31 Knochen");
  for (const bone of ["Root", "BreastL", "BreastR", "GluteL", "GluteR"]) await expect(page.locator(".figure-bones")).toContainText(bone);
  await expect(styles.getByRole("button")).toHaveText(["Claude", "Quaternius"]);
  await styles.getByRole("button", { name: "Claude" }).tap();
  await expect(stage).toHaveAttribute("data-style", "claude");
  await expect(page.locator(".figure-clip strong")).toHaveText(["Stehen", "Laufen", "In der Luft", "Springen", "Absprung", "Landung", "Schlagen", "Hintern zeigen"]);
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(0);
  await page.getByRole("button", { name: /^Laufen/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "jog");
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("galerie-mili.png") });
  for (let tap = 0; tap < 4; tap++) await zoomIn.tap();
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("galerie-mili-gesicht.png") });
  for (let tap = 0; tap < 3; tap++) await zoomOut.tap();
  await expect(stage).toHaveAttribute("data-zoom", "1.00");
  // Her looks: one face, hairstyle and dress, only the dress's colour to choose; the animation keeps running.
  const looks = page.locator(".figure-card").filter({ has: page.getByRole("heading", { name: "Aussehen" }) });
  const triangles = Number(((await page.locator(".figure-facts").textContent()) ?? "").match(/([\d.]+) Dreiecke/)?.[1].replace(/\./g, ""));
  expect(triangles).toBeGreaterThan(10000);
  expect(triangles).toBeLessThanOrEqual(45000);
  await expect(looks.getByRole("group")).toHaveCount(1);
  await expect(looks.getByRole("group", { name: "Farbe", exact: true }).getByRole("button")).toHaveCount(7);
  await expect(stage).toHaveAttribute("data-look", "farbe=mandarine");
  await looks.getByRole("button", { name: "Pink" }).tap();
  await expect(stage).toHaveAttribute("data-look", "farbe=pink");
  await expect(looks.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "true");
  await expect(looks.getByRole("heading", { name: /^Farbe/ })).toContainText("Pink");
  await expect(stage).toHaveAttribute("data-loop", "jog");
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("galerie-mili-pink.png") });
  await looks.screenshot({ path: info.outputPath("galerie-mili-aussehen.png") });
  await looks.getByRole("button", { name: "Mandarine" }).tap();
  await expect(stage).toHaveAttribute("data-look", "farbe=mandarine");
  for (let tap = 0; tap < 4; tap++) await zoomIn.tap();
  await page.waitForTimeout(400);
  await stage.screenshot({ path: info.outputPath("galerie-mili-bob.png") });
  for (let tap = 0; tap < 3; tap++) await zoomOut.tap();
  await styles.getByRole("button", { name: "Quaternius" }).tap();
  await expect(stage).toHaveAttribute("data-style", "quaternius");
  await expect(page.locator(".figure-clip")).toHaveCount(23);
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(0);
  await page.getByRole("button", { name: /^Hintern zeigen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "taunt");
  expect(blocked).toEqual([]);
  await page.getByRole("button", { name: /^Schlagen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "punch");
  await page.getByRole("button", { name: "Malik" }).tap();
  await expect(styles).toHaveCount(0);
  await page.getByRole("button", { name: "Wikinger Max", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-character", "rig_max");

  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.screenshot({ path: info.outputPath("galerie-320.png") });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.screenshot({ path: info.outputPath("galerie-quer.png") });
  await page.setViewportSize({ width: 390, height: 844 });

  // Without WebGL the portrait stands in; the list stays usable.
  await stage.locator("canvas").evaluate(canvas => (canvas as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(page.getByRole("img", { name: "Wikinger Max", exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("nicht verfügbar");
  await page.getByRole("button", { name: "MC Goldie" }).tap();
  await expect(page.getByRole("img", { name: "MC Goldie" })).toBeVisible();

  await page.getByRole("button", { name: "Zurück", exact: true }).tap();
  await expect(chest).toBeVisible();
  expect(errors).toEqual([]);
});

test("Figurengalerie: Entwickler sehen keine Admin-Entwürfe", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  await page.emulateMedia({ reducedMotion: "reduce" });
  // A developer invited by the owner (admin), then logged in on this phone.
  await loginTestOwner(page.request);
  const invite = await page.request.post("/api/account/invitations", { data: { role: "developer" } });
  expect(invite.ok(), await invite.text()).toBe(true);
  const { invitation } = await invite.json();
  expect((await page.request.post("/api/account/logout", { data: {} })).ok()).toBe(true);
  const register = await page.request.post("/api/account/register", { data: { username: `Dev_${Date.now()}`, password: "a good browser test password", invitation } });
  expect(register.ok(), await register.text()).toBe(true);
  expect((await register.json()).account.role).toBe("developer");
  await page.goto("/");
  await page.getByRole("button", { name: "Figurengalerie öffnen" }).tap();
  await expect(page.getByRole("heading", { name: "Figurengalerie", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Figur wählen" }).getByRole("button")).toHaveCount(19);
  await expect(page.getByRole("button", { name: "TheGoldenSchmidt", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Entwürfe" }).getByRole("button")).toHaveText(["TheGoldenSchmidt (neu)", "Wikinger Max (neu)", "Krösus", "Lil Schmidt (Claude)", "Wikinger Max (Claude)", "Wikinger Max (Q-Kopf)"]);
  await expect(page.getByRole("button", { name: /Hot Mili/ })).toHaveCount(0);
});

test("Kampfanimationen laden erst bei Auswahl und bleiben beim Wechsel des Skeletts aktiv", async ({ page }, info) => {
  const requests: string[] = [], errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (r.url().includes("/models/combat.")) requests.push(r.url().split("/").pop()!); });
  await loginTestOwner(page.request);
  await page.goto("/");
  await page.getByRole("button", { name: "Figurengalerie öffnen" }).tap();
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ });
  await expect(stage).toHaveAttribute("data-webgl", "ready");
  expect(requests).toEqual([]);

  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Kampf").tap();
  await expect(stage).toHaveAttribute("data-loop", "fightIdle");
  await expect(page.locator(".figure-clip")).toHaveCount(42);
  await expect(page.locator(".figure-combat .figure-clip:disabled")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("galerie-kampf.png") });
  await page.getByRole("button", { name: /^Hoher Kick/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "kickHigh");
  await button("TheGoldenSchmidt").tap();
  await expect(stage).toHaveAttribute("data-character", "rig_sonnenschmied");
  await expect(stage).toHaveAttribute("data-loop", "kickHigh");
  await button("Viertel Tempo").tap();
  await page.screenshot({ path: info.outputPath("galerie-kick.png") });
  await page.getByRole("button", { name: /^Sonnenbeben/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "sunQuake");
  await button("Wikinger Max").tap();
  await expect(stage).toHaveAttribute("data-character", "rig_max");
  await expect(stage).toHaveAttribute("data-loop", "sunQuake");
  await page.getByRole("button", { name: /^Block unten/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "blockLow");
  await button("Spiel").tap();
  await expect(stage).toHaveAttribute("data-loop", "idle");
  await button("Kampf").tap();
  await expect(stage).toHaveAttribute("data-loop", "blockLow");
  await button("The Hot Mili").tap();
  await expect(stage).toHaveAttribute("data-character", "lab_mili");
  await expect(stage).toHaveAttribute("data-loop", "idle");
  await expect(button("Kampf")).toHaveCount(0);
  expect(requests).toEqual(["combat.kit.glb", "combat.max.glb"]);
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: neue Clips laden erst beim Öffnen, vergleichen Alt und Neu auf beiden Skeletten und zeigen Kombos", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const requests: string[] = [], errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/\/models\/(lab\/)?combat/.test(r.url())) requests.push(r.url().split("/models/").pop()!); });
  await loginTestOwner(page.request);
  await page.goto("/");
  await page.getByRole("button", { name: "Figurengalerie öffnen" }).tap();
  await expect(page.getByRole("img", { name: /^3D-Ansicht/ })).toHaveAttribute("data-webgl", "ready");
  expect(requests).toEqual([]);

  await page.getByRole("button", { name: /^Kampf-Pilot öffnen/ }).tap();
  await expect(page.getByRole("heading", { name: "Kampf-Pilot", exact: true })).toBeVisible();
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ }), tile = (name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });
  // Old and new version of the same clip on the same figure, one pane each; portrait stacks the panes.
  await expect(stage).toHaveAttribute("data-figures", /^(\S+):punch \1:neu:punch$/);
  await expect(stage).toHaveAttribute("data-layout", "rows");
  await expect(page.locator(".combat-pilot__clip")).toHaveCount(23);
  await expect(page.locator(".combat-pilot__ticks li[data-kind=contact]")).toHaveCount(1);

  await tile("Haken").tap();
  await page.getByRole("button", { name: "Bisher", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:hook$/);
  await page.getByRole("button", { name: "Neu", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:hook$/);

  // A clip without predecessor: comparison off, scrubbing to the contact frame names the phase.
  await tile("Rundtritt").tap();
  await expect(page.getByRole("button", { name: "Bisher", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Pause" }).tap();
  await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill("9");
  await expect(page.locator(".combat-pilot__phase")).toHaveText("Kontakt");
  await page.getByRole("button", { name: "Ein Bild zurück" }).tap();
  await expect(page.locator(".combat-pilot__phase")).toHaveText("Beschleunigen");
  await page.getByRole("button", { name: "Viertel Tempo" }).tap();
  await page.screenshot({ path: info.outputPath("pilot-rundtritt.png") });

  await page.getByRole("button", { name: /Jab → Gerade → Haken/ }).tap();
  await expect(stage).toHaveAttribute("data-clip", "kombo:jabCrossHook");
  await expect(stage).toHaveAttribute("data-figures", /^\S+:kombo:jabCrossHook \S+:ziel:jabCrossHook$/);
  await expect(page.locator(".combat-pilot__ticks li[data-kind=contact]")).toHaveCount(3);
  // The target stands where each hit just lands (measured on the shown bodies) and only ever slides back.
  await expect(stage).toHaveAttribute("data-spacing", /^\d\.\d{3} \d\.\d{3} \d\.\d{3}$/);
  const gaps = (await stage.getAttribute("data-spacing"))!.split(" ").map(Number);
  for (const gap of gaps) expect(gap).toBeGreaterThan(.6);
  await page.getByRole("button", { name: "Ziel", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:kombo:jabCrossHook$/);
  await expect(stage).not.toHaveAttribute("data-spacing", /./);

  await page.getByRole("button", { name: "Wikinger Max", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:kombo:jabCrossHook");
  await tile("Sonnenbeben").tap();
  await page.getByRole("button", { name: "Beide", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:sunQuake rig_max:neu:sunQuake");
  await page.getByRole("button", { name: "Note 4 von 5" }).tap();
  await expect(page.getByRole("button", { name: "Note 4 von 5" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^1 von 23 bewertet/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("pilot-max-vergleich.png") });

  await page.getByRole("button", { name: "Zurück", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Figurengalerie", exact: true })).toBeVisible();
  expect(new Set(requests)).toEqual(new Set(["lab/combat-pilot.kit.glb", "combat.kit.glb", "lab/combat-pilot.max.glb", "combat.max.glb"]));
  expect(requests.length).toBe(4);
  expect(errors).toEqual([]);
});

test("Kampf-Pilot Stufe 2: eigenes Paket erst bei Bedarf, Vergleich, Folgen mit reagierendem Ziel und getrennte Bewertung", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const requests: string[] = [], errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/\/models\/(lab\/)?combat/.test(r.url())) requests.push(r.url().split("/models/").pop()!); });
  await loginTestOwner(page.request);
  await page.goto("/");
  await page.getByRole("button", { name: "Figurengalerie öffnen" }).tap();
  await page.getByRole("button", { name: /^Kampf-Pilot öffnen/ }).tap();
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ }), tile = (name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) });
  await expect(stage).toHaveAttribute("data-figures", /:neu:punch$/);
  expect(requests).not.toContain("lab/combat-pilot2.kit.glb");

  await page.getByRole("button", { name: /^Stufe 2/ }).tap();
  await expect(page.locator(".combat-pilot")).toHaveAttribute("data-tier", "2");
  await expect(page.locator(".combat-pilot__clip")).toHaveCount(23);
  await expect(page.getByRole("heading", { name: "Folgen", exact: true })).toBeVisible();
  // The first clip of the stage, kept from the existing pack, against itself.
  await expect(stage).toHaveAttribute("data-figures", /^(\S+):retreat \1:neu:retreat$/);
  await tile("Niederschlag").tap();
  await expect(stage).toHaveAttribute("data-figures", /^(\S+):hit \1:neu:knockdown$/);
  await page.getByRole("button", { name: "Neu", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:knockdown$/);
  await page.getByRole("button", { name: "Pause" }).tap();
  await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill("13");
  await expect(page.locator(".combat-pilot__phase")).toHaveText("Bodenkontakt");
  await expect(page.getByText("Kampfhaltung → Am Boden")).toBeVisible();

  // Low, then high: the target blocks low, stands up, is knocked down and gets up again.
  await page.getByRole("button", { name: /Tief, dann hoch/ }).tap();
  await expect(stage).toHaveAttribute("data-clip", "kombo:lowHigh");
  await expect(stage).toHaveAttribute("data-figures", /^\S+:kombo:lowHigh \S+:ziel:lowHigh$/);
  await expect(page.locator(".combat-pilot__ticks li[data-kind=contact]")).toHaveCount(2);
  await expect(stage).toHaveAttribute("data-spacing", /^\d\.\d{3} \d\.\d{3}$/);
  await expect(page.getByText("Tiefe Deckung, zwischen den Treffern Kampfhaltung")).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).tap();
  for (const [frame, name] of [["7", "tief"], ["28", "hoch"], ["60", "aufstehen"]] as const) {
    await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill(frame);
    await page.screenshot({ path: info.outputPath(`pilot2-folge-${name}.png`) });
  }

  // Charge against the guard: one hit breaks the high block, the target stays dizzy.
  await page.getByRole("button", { name: /Aufladen gegen Deckung/ }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:kombo:chargeBreak \S+:ziel:chargeBreak$/);
  await expect(page.locator(".combat-pilot__ticks li[data-kind=contact]")).toHaveCount(1);
  await expect(stage).toHaveAttribute("data-spacing", /^\d\.\d{3}$/);
  await page.getByRole("button", { name: "Pause" }).tap();
  await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill("28");
  await page.screenshot({ path: info.outputPath("pilot2-blockbruch.png") });

  await page.getByRole("button", { name: "Wikinger Max", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^rig_max:kombo:chargeBreak \S+:ziel:chargeBreak$/);
  await tile("Superschlag").tap();
  await page.getByRole("button", { name: "Beide", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:superPunch rig_max:neu:superPunch");

  // Ratings of each stage are kept apart.
  await page.getByRole("button", { name: "Note 5 von 5" }).tap();
  await expect(page.getByText(/^1 von 23 bewertet/)).toBeVisible();
  await page.getByRole("button", { name: /^Stufe 1/ }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:punch rig_max:neu:punch");
  await expect(page.getByText(/^0 von 23 bewertet/)).toBeVisible();

  expect(new Set(requests)).toEqual(new Set(["lab/combat-pilot.kit.glb", "combat.kit.glb", "lab/combat-pilot2.kit.glb", "lab/combat-pilot2.max.glb", "combat.max.glb", "lab/combat-pilot.max.glb"]));
  expect(requests.length).toBe(6);
  expect(errors).toEqual([]);
});

test("Kampf-Pilot Stufe 3: geliehene Züge gegen den bisherigen Clip, ohne Codex, Folgen mit Stufe-1-Clips", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const requests: string[] = [], errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/\/models\/(lab\/)?combat/.test(r.url())) requests.push(r.url().split("/models/").pop()!); });
  await loginTestOwner(page.request);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ });
  await button("Figurengalerie öffnen").tap();
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(stage).toHaveAttribute("data-figures", /:neu:punch$/);
  // All stages share one row: a wrapped third stage stays out of sight in the phone's small panel.
  const top = async (name: RegExp) => (await button(name).boundingBox())!.y;
  expect(await top(/^Stufe 3/)).toBe(await top(/^Stufe 1/));
  // Stage 3 has no alternatives: the Codex view switches off and stays unavailable there.
  await button(/^Codex-Varianten/).tap();
  await expect(page.locator(".combat-pilot")).toHaveAttribute("data-codex", "true");
  await button(/^Stufe 3/).tap();
  await expect(page.locator(".combat-pilot")).toHaveAttribute("data-tier", "3");
  await expect(page.locator(".combat-pilot")).toHaveAttribute("data-codex", "false");
  await expect(button(/^Codex-Varianten/)).toBeDisabled();
  await expect(page.locator(".combat-pilot__clip")).toHaveCount(9);
  await expect(page.getByRole("heading", { name: "Folgen", exact: true })).toBeVisible();
  // The running jab against the jab the game plays today.
  await expect(stage).toHaveAttribute("data-figures", /^(\S+):punch \1:neu:jabRun$/);
  await page.screenshot({ path: info.outputPath("pilot3-laufschlag.png") });
  await button(/^Geworfen/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:thrown$/);
  await expect(page.getByText("Neu, ohne Vorgänger: nichts zum Vergleichen.")).toBeVisible();

  // The running jab continues with the stage-1 cross against a reacting target.
  await button(/Laufschlag → Gerade/).tap();
  await expect(stage).toHaveAttribute("data-clip", "kombo:runJabCross");
  await expect(stage).toHaveAttribute("data-figures", /^\S+:kombo:runJabCross \S+:ziel:runJabCross$/);
  await expect(page.locator(".combat-pilot__ticks li[data-kind=contact]")).toHaveCount(2);
  await expect(stage).toHaveAttribute("data-spacing", /^\d\.\d{3} \d\.\d{3}$/);

  await button("Wikinger Max").tap();
  await button(/^Fußfeger/).tap();
  await button("Beide").tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:kickLow rig_max:neu:sweep");
  await page.screenshot({ path: info.outputPath("pilot3-fussfeger-max.png") });
  await button("Note 4 von 5").tap();
  await expect(page.getByText(/^1 von 9 bewertet/)).toBeVisible();
  await button(/^Stufe 2/).tap();
  await expect(page.getByText(/^0 von 23 bewertet/)).toBeVisible();

  expect(new Set(requests)).toEqual(new Set(["lab/combat-pilot.kit.glb", "combat.kit.glb", "lab/combat-pilot-codex.kit.glb", "lab/combat-pilot3.kit.glb",
    "lab/combat-pilot3.max.glb", "combat.max.glb", "lab/combat-pilot2.max.glb"]));
  expect(errors).toEqual([]);
});

test("Kampf-Pilot Stufe 4: zweite Fassungen gegen Stufe 1, Spezialattacke, Fatality zu zweit und Entwürfe auf Wahl", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const requests: string[] = [], errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/\/models\/lab\//.test(r.url())) requests.push(r.url().split("/models/").pop()!); });
  await loginTestOwner(page.request);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ });
  await button("Figurengalerie öffnen").tap();
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(stage).toHaveAttribute("data-figures", /:neu:punch$/);
  await button(/^Stufe 4/).tap();
  await expect(page.locator(".combat-pilot")).toHaveAttribute("data-tier", "4");
  // Six clips, the fatality of two of them together, two combos.
  await expect(page.locator(".combat-pilot__clip")).toHaveCount(9);
  // The second version stands beside the stage-1 clip it replaces, not beside the old one of the game.
  await button("Beide").tap();
  await expect(stage).toHaveAttribute("data-figures", /^(\S+):uppercut \1:neu:uppercut$/);
  expect(requests).toContain("lab/combat-pilot.kit.glb");
  await button(/^Meteorhammer/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:meteorHammer$/);
  await expect(button("Effekte")).toHaveAttribute("aria-pressed", "true");
  // Bodies are solid unless switched off, which shows the clips as they are.
  await expect(button("Feste Körper")).toHaveAttribute("aria-pressed", "true");
  await button("Feste Körper").tap();
  await expect(button("Feste Körper")).toHaveAttribute("aria-pressed", "false");
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:meteorHammer$/);
  await button("Feste Körper").tap();

  // The fatality: two figures. Drafts load only once chosen, as attacker or as opponent.
  await button(/^Nägel mit Köpfen nailStrike \+ nailVictim/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:\S+ rig_malik:\S+$/);
  expect(requests.filter(f => /forge|kroesus/.test(f))).toEqual([]);
  await page.getByRole("group", { name: "Entwürfe" }).getByRole("button", { name: "TheGoldenSchmidt (neu)" }).tap();
  await page.getByRole("group", { name: "Gegner" }).getByRole("button", { name: "Krösus" }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^lab_schmidt_forge:\S+ lab_kroesus:\S+$/, { timeout: 30000 });
  expect(new Set(requests.filter(f => /forge|kroesus/.test(f)))).toEqual(new Set(["lab/schmidt_forge.glb", "lab/kroesus.glb"]));
  await button("Pause").tap();
  const slider = page.getByRole("slider", { name: "Zeitpunkt in Bildern" });
  for (const [frame, name] of [["52", "hammer"], ["104", "kopf"], ["138", "trophaee"]]) {
    await slider.fill(frame);
    await page.screenshot({ path: info.outputPath(`pilot4-${name}.png`) });
  }
  await button("Note 4 von 5").tap();
  await expect(page.getByText(/^1 von 9 bewertet/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Kampf-Pilot Stufe 5 und The Hot Mili: Spielfassung mit Würfen zu zweit, eigene Haltung und Schläge nur bei ihr", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const requests: string[] = [], errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/\/models\/lab\//.test(r.url())) requests.push(r.url().split("/models/").pop()!); });
  await loginTestOwner(page.request);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ }), pilot = page.locator(".combat-pilot"), clips = page.locator(".combat-pilot__clip");
  await button("Figurengalerie öffnen").tap();
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(stage).toHaveAttribute("data-figures", /:neu:punch$/);
  await button(/^Stufe 5/).tap();
  await expect(pilot).toHaveAttribute("data-tier", "5");
  // Twelve clips, both throws with their victim, three combos.
  await expect(clips).toHaveCount(17);
  await page.getByRole("group", { name: "Entwürfe" }).getByRole("button", { name: "TheGoldenSchmidt (neu)" }).tap();
  await button(/^Wurf über die Schulter throwOver \+ thrown/).tap();
  await page.getByRole("group", { name: "Gegner" }).getByRole("button", { name: "Krösus" }).tap();
  await expect(stage).toHaveAttribute("data-figures", /^lab_schmidt_forge:\S+ lab_kroesus:\S+$/, { timeout: 30000 });
  await button("Pause").tap();
  await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill("10");
  await page.screenshot({ path: info.outputPath("pilot5-wurf.png") });
  expect(requests).not.toContain("lab/mili.fight.glb");

  // Her stage opens with her and closes with the next figure: no other skeleton plays her clips.
  await button("The Hot Mili").tap();
  await expect(pilot).toHaveAttribute("data-tier", "7");
  await expect(page.locator(".combat-pilot__tiers button")).toHaveText([/^The Hot Mili/]);
  // Fourteen clips, her fatality for two, three combos.
  await expect(clips).toHaveCount(18);
  await button(/^Flammenrad/).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:roundhouseKick", { timeout: 30000 });
  await expect(stage).toHaveAttribute("data-effect", /roundhouseKick/);
  expect(requests).toContain("lab/mili.fight.glb");
  await button("Pause").tap();
  await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill("11");
  await page.screenshot({ path: info.outputPath("mili-flammenrad.png") });
  await button(/^Glutstoß → Stichflamme/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^lab_mili:kombo:flamme \S+:ziel:flamme$/);
  await button(/^Backpfeife → Flammenrad/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^lab_mili:kombo:rad \S+:ziel:rad$/);
  await expect(stage).toHaveAttribute("data-effect", /hook roundhouseKick/);

  // The poison cloud has an opponent who answers it, first the one chosen for the throws; without a target and without effects the clip stays.
  await button(/^Giftwolke/).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:gasCloud lab_kroesus:ziel", { timeout: 30000 });
  expect(requests).toContain("lab/mili-foe.max.glb");
  await page.getByRole("group", { name: "Gegner" }).getByRole("button", { name: "Malik" }).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:gasCloud rig_malik:ziel", { timeout: 30000 });
  await expect(stage).toHaveAttribute("data-effect", /gasCloud/);
  expect(requests).toContain("lab/mili-foe.kit.glb");
  await button("Pause").tap();
  for (const [frame, name] of [["42", "wolke"], ["96", "umgekippt"], ["156", "benebelt"]]) {
    await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill(frame);
    await page.screenshot({ path: info.outputPath(`mili-gift-${name}.png`) });
  }
  await button("Ziel").tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:gasCloud");
  await button("Effekte").tap();
  await expect(stage).not.toHaveAttribute("data-effect");
  await button("Effekte").tap(); await button("Ziel").tap();

  // Her fatality, on either skeleton; scrubbing back brings the burnt one back.
  await button(/^Brennender Luftkuss kissStrike \+ kissVictim/).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:kissStrike rig_malik:neu:kissVictim");
  await expect(stage).toHaveAttribute("data-effect", /fireKiss/);
  await button("Pause").tap();
  for (const [frame, name] of [["68", "kuss"], ["105", "brennt"], ["135", "skelett"], ["200", "haufen"], ["10", "zurueck"]]) {
    await page.getByRole("slider", { name: "Zeitpunkt in Bildern" }).fill(frame);
    await page.screenshot({ path: info.outputPath(`mili-fatality-${name}.png`) });
  }
  await page.getByRole("group", { name: "Gegner" }).getByRole("button", { name: "Krösus" }).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:kissStrike lab_kroesus:neu:kissVictim", { timeout: 30000 });
  await button("Wikinger Max").tap();
  await expect(pilot).toHaveAttribute("data-tier", "5");
  await expect(clips).toHaveCount(17);

  // From her page in the gallery the pilot opens with her at once.
  await page.goBack();
  await button("The Hot Mili").tap();
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:fightIdle", { timeout: 30000 });
  expect(errors).toEqual([]);
});

test("Kampf-Pilot Stufe 6: Spezialangriffe von Golden Kombat gegen den geliehenen Clip, ohne Folgen", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const requests: string[] = [], errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (/\/models\/(lab\/)?combat/.test(r.url())) requests.push(r.url().split("/models/").pop()!); });
  await loginTestOwner(page.request);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ }), pilot = page.locator(".combat-pilot"), slider = page.getByRole("slider", { name: "Zeitpunkt in Bildern" });
  await button("Figurengalerie öffnen").tap();
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(stage).toHaveAttribute("data-figures", /:neu:punch$/);
  await button(/^Stufe 6/).tap();
  await expect(pilot).toHaveAttribute("data-tier", "6");
  await expect(page.locator(".combat-pilot__clip")).toHaveCount(8);
  await expect(page.getByRole("heading", { name: "Folgen", exact: true })).toHaveCount(0);
  // The specials open with their effects and an opponent who answers them; both can be left out.
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:goldBind rig_(jonas|malik):ziel$/);
  await expect(page.getByText("Neu, ohne Vorgänger: nichts zum Vergleichen.")).toBeVisible();
  await expect(button("Effekte")).toHaveAttribute("aria-pressed", "true");
  await button("Ziel").tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:goldBind$/);
  await button("Ziel").tap();
  // Every effect runs through its whole timeline without an error, and can be switched off.
  for (const [name, id] of [["Goldbann", "goldBind"], ["Goldstatue", "goldStatue"], ["Goldsturz", "goldDive"], ["Schattenkette", "chainHook"], ["Schattensprung", "portKick"], ["Ausweichschritt", "backStep"], ["Vorstoß", "dashStep"]]) {
    await button(new RegExp(`^${name}`)).tap();
    await expect(stage).toHaveAttribute("data-effect", `Effekt ${id}`);
    await button("Pause").tap();
    for (const frame of ["6", "9", "15", "20"]) { await slider.fill(frame); await expect(slider).toHaveValue(frame); }
  }
  await button(/^Schattenkette/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^\S+:neu:chainHook rig_(jonas|malik):ziel$/);
  await button("Pause").tap();
  await slider.fill("10");
  await page.screenshot({ path: info.outputPath("pilot6-kette.png") });
  await button("Effekte").tap();
  await expect(button("Effekte")).toHaveAttribute("aria-pressed", "false");
  await expect(stage).not.toHaveAttribute("data-effect", /./);
  await button("Effekte").tap();
  await expect(stage).toHaveAttribute("data-effect", "Effekt chainHook");
  // The clip the game borrows today comes from the stage it belongs to.
  await button(/^Schattenfontäne/).tap();
  await button("Beide").tap();
  await expect(stage).toHaveAttribute("data-figures", /^(\S+):sunQuake \1:neu:shadowGeyser rig_(jonas|malik):ziel$/);
  await button("Pause").tap();
  await slider.fill("10");
  await page.screenshot({ path: info.outputPath("pilot6-fontaene.png") });
  await button("Wikinger Max").tap();
  await button(/^Goldsturz/).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:airSlam rig_max:neu:goldDive rig_malik:ziel");
  await button(/^Vorstoß/).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:advance rig_max:neu:dashStep");
  await button("Note 5 von 5").tap();
  await expect(page.getByText(/^1 von 8 bewertet/)).toBeVisible();
  expect(requests).toContain("lab/combat-pilot6.kit.glb"); expect(requests).toContain("lab/combat-pilot6.max.glb");
  expect(errors).toEqual([]);
});

test("Kampf-Pilot vergleicht Pilot und Codex bei 80 % und trennt ihre Noten", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const errors: string[] = [], requests: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => { if (r.url().includes("-codex.")) requests.push(r.url().split("/models/").pop()!); });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await loginTestOwner(page.request);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ });
  await button("Figurengalerie öffnen").tap();
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(stage).toHaveAttribute("data-figures", /:neu:punch$/);
  expect(requests).toEqual([]);
  await button(/^Codex-Varianten/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^(\S+):neu:punch \1:codex:punch$/);
  await expect(page.locator(".combat-pilot__clip")).toHaveCount(11);
  await button("80 % Tempo").tap();
  await expect(button("80 % Tempo")).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("codex-vergleich.png") });
  await button(/^Rundtritt/).tap();
  await expect(stage).toHaveAttribute("data-figures", /:neu:roundhouseKick \S+:codex:roundhouseKick$/);
  await button("Note 4 von 5").tap();
  await page.getByLabel("Anmerkung").fill("Besser lesbar");
  await button(/^Pilot Note/).tap();
  await expect(page.getByLabel("Anmerkung")).toHaveValue("");
  await button("Note 3 von 5").tap();
  await button("Bewertungen kopieren").tap();
  await expect(page.getByText("Als Tabelle kopiert.")).toBeVisible();
  const table = await page.evaluate(() => navigator.clipboard.readText());
  expect(table).toContain("| Pilot | 3 | 80 % |  |");
  expect(table).toContain("| Codex | 4 | 80 % | Besser lesbar |");
  await button(/^Spiel & Pilot/).tap();
  await expect(button("Note 3 von 5")).toHaveAttribute("aria-pressed", "true");
  await button(/^Codex-Varianten/).tap();
  await expect(button("Note 4 von 5")).toHaveAttribute("aria-pressed", "true");
  await button("Wikinger Max").tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:neu:roundhouseKick rig_max:codex:roundhouseKick");
  await button(/^Stufe 2/).tap();
  await expect(page.locator(".combat-pilot__clip")).toHaveCount(10);
  await button(/Tief, dann hoch/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^rig_max:codex:kombo:lowHigh \S+:codex:ziel:lowHigh$/);
  await expect(stage).toHaveAttribute("data-spacing", /^\d\.\d{3} \d\.\d{3}$/);
  await button("Pilot").tap();
  await expect(stage).toHaveAttribute("data-figures", /^rig_max:kombo:lowHigh \S+:ziel:lowHigh$/);
  await button(/^Niederschlag/).tap();
  await button("Beide").tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:neu:knockdown rig_max:codex:knockdown");
  for (const [width, height] of [[320, 568], [915, 412]]) {
    await page.setViewportSize({ width, height });
    await expect(button("80 % Tempo")).toBeInViewport();
    const bar = page.locator(".combat-pilot__transport");
    expect(await bar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`codex-${width}.png`) });
  }
  expect(requests.sort()).toEqual(["lab/combat-pilot-codex.kit.glb", "lab/combat-pilot-codex.max.glb",
    "lab/combat-pilot2-codex.kit.glb", "lab/combat-pilot2-codex.max.glb"]);
  expect(errors).toEqual([]);
});

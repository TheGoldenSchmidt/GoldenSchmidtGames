import { test, expect, type Page } from "@playwright/test";
import { CHARACTERS } from "../../shared/characters";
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
  await expect(picks).toHaveCount(14);
  await expect(page.getByRole("group", { name: "Figuren der Spiele" }).getByRole("button")).toHaveText(CHARACTERS.map(c => c.name));
  await expect(page.getByRole("group", { name: "Ersatzfiguren und Entwürfe" }).getByRole("button")).toHaveText(["MC Goldie (alt)", "Lil Schmidt (alt)", "Kiki Komet", "Malik", "Wikinger Max (Claude)", "Wikinger Max (Q-Kopf)"]);
  await expect(page.getByRole("button", { name: "MC Goldie (alt)", exact: true })).toHaveAttribute("aria-pressed", "true");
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
  await page.getByRole("button", {name: "MC Goldie (alt)",exact:true}).tap();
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

  await page.getByRole("button", { name: "Lil Schmidt (alt)", exact: true }).tap();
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
  await expect(page.locator(".figure-facts")).toContainText("Stern-Emblem, Heldenmaske");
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
  // The Hot Mili: Codex' body on the prototype skeleton with breast bones, Claude's clips, Quaternius transferred.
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
  await expect(page.locator(".figure-facts")).toContainText("In der Figurenwahl aller Spiele, auch in Unity");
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
  await page.getByRole("button", { name: "Malik", exact: true }).tap();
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
  await page.getByRole("button", { name: "MC Goldie (alt)", exact: true }).tap();
  await expect(page.getByRole("img", { name: "MC Goldie" })).toBeVisible();

  await page.getByRole("button", { name: "Zurück", exact: true }).tap();
  await expect(chest).toBeVisible();
  expect(errors).toEqual([]);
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

/** Opens the pilot from the gallery's first figure (MC Goldie); collects page errors, bindings that find no bone, and the fight packs loaded. */
async function openPilot(page: Page) {
  const errors: string[] = [], packs: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.text().includes("PropertyBinding")) errors.push(m.text()); });
  page.on("request", r => {
    const file = new URL(r.url()).pathname.split("/").pop()!.replace(/-[\w-]{8}\.glb$/, ".glb");
    if (/^(combat|fight_anims|max_fight|mili-foe).*\.glb$|(\.fight|forge|kroesus)\.glb$/.test(file)) packs.push(file);
  });
  await loginTestOwner(page.request);
  await page.goto("/");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const stage = page.getByRole("img", { name: /^3D-Ansicht/ }), pilot = page.locator(".combat-pilot"), slider = page.getByRole("slider", { name: "Zeitpunkt in Bildern" });
  const tab = (name: string) => page.getByRole("tab", { name, exact: true }).tap();
  const group = (name: string) => page.getByRole("group", { name, exact: true });
  /** Picks a theme and one of its animations; the tab stays „Auswahl“. */
  const choose = async (theme: string, name: string) => {
    await tab("Auswahl");
    await group("Thema").getByRole("button", { name: theme, exact: true }).tap();
    await page.locator(".combat-pilot__clip").filter({ hasText: new RegExp(`^${name}`) }).first().tap();
  };
  const figure = async (name: string) => { await tab("Figur"); await page.locator(".combat-pilot__figures").getByRole("button", { name, exact: true }).tap(); };
  const at = async (frame: number) => { await slider.fill(`${frame}`); await expect(slider).toHaveValue(`${frame}`); };
  await button("Figurengalerie öffnen").tap();
  await expect(stage).toHaveAttribute("data-webgl", "ready");
  expect(packs).toEqual([]);
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(page.getByRole("heading", { name: "Kampf-Pilot", exact: true })).toBeVisible();
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:spiel:goldCoin rig_malik:ziel");
  return { errors, packs, button, stage, pilot, slider, tab, group, choose, figure, at, clips: page.locator(".combat-pilot__clip"), contacts: page.locator(".combat-pilot__ticks li[data-kind=contact]"), phase: page.locator(".combat-pilot__phase") };
}

test("Kampf-Pilot: zehn Themen auf einen Blick, jede Animation einmal, Blättern mit den Pfeilen und nur das Paket des Spiels", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const { errors, packs, button, stage, pilot, tab, group, clips, choose, phase, at } = await openPilot(page);
  // The special it opens with and its opponent move as in the games: the pack of their skeleton and what fits it to the broad figure. Nothing older.
  expect(new Set(packs)).toEqual(new Set(["fight_anims.glb", "mc_goldie.fight.glb"]));
  // Themes, tabs, stage and timeline are on the screen without scrolling.
  const themes = group("Thema").getByRole("button");
  await expect(themes).toHaveText(["Garde", "Schatten", "Schläge", "Tritte", "Luft", "Kombos", "Würfe", "Bewegung", "Abwehr", "Treffer"]);
  for (const part of [...await themes.all(), ...await page.getByRole("tab").all(), stage, page.getByRole("slider"), clips.first()]) await expect(part).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("pilot-themen.png") });
  // Every special attack of a faction stands together in its theme.
  await expect(clips).toHaveText([/^Goldtaler/, /^Goldbann/, /^Goldschild/, /^Kronensturz/, /^Goldsturz/, /^Goldstatue/, /^Meteorhammer/, /^Amboss der Sonne/, /^Goldene Statue/, /^Nägel mit Köpfen/, /^Sieger/, /^Verlierer/, /^Goldene Faust/]);
  await themes.filter({ hasText: "Schatten" }).tap();
  await expect(clips).toHaveText([/^Schattenklinge/, /^Schattenkette/, /^Schattenschritt/, /^Schattensprung/, /^Sichelrutsch/, /^Schattenfontäne/, /^Sichelmond/, /^Nacht der tausend Klingen/, /^Galgen/, /^Tausend Schatten/]);
  // Looking into a theme does not change the stage; every animation is offered exactly once.
  await expect(pilot).toHaveAttribute("data-item", "goldCoin");
  const names: string[] = [];
  for (const theme of await themes.all()) { await theme.tap(); await expect(theme).toHaveAttribute("aria-pressed", "true"); names.push(...await clips.allTextContents()); }
  expect(names.length).toBe(87); expect(new Set(names).size).toBe(87);

  // The arrows on the stage step through everything, across the themes and from any tab.
  await tab("Ansicht");
  await button("Vorige Animation").tap();
  await expect(pilot).toHaveAttribute("data-item", "death");
  await expect(pilot).toHaveAttribute("data-theme", "treffer");
  await button("Nächste Animation").tap();
  await button("Nächste Animation").tap();
  await expect(stage).toHaveAttribute("data-figures", /^rig_mc_goldie:spiel:goldBind /);
  await choose("Garde", "Goldene Faust");
  await button("Nächste Animation").tap();
  await expect(pilot).toHaveAttribute("data-item", "shadowBlade");
  await expect(clips.filter({ hasText: "Schattenklinge" })).toHaveAttribute("aria-pressed", "true");

  // Frame by frame with the clip's marks.
  await choose("Schläge", "Jab");
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:spiel:punch");
  await button("Pause").tap();
  const ms = Number((await page.locator(".combat-pilot__ticks li[data-kind=contact]").textContent())!.match(/bei (\d+),(\d+)/)!.slice(1).join("")), frame = Math.round(ms * .03);
  await at(frame);
  await expect(phase).toHaveText("Kontakt");
  await button("Ein Bild zurück").tap();
  await expect(phase).toHaveText("Beschleunigen");
  await button("Viertel Tempo").tap();
  await expect(button("Viertel Tempo")).toHaveAttribute("aria-pressed", "true");
  await tab("Ansicht");
  await button("Marken").tap();
  await expect(page.locator(".combat-pilot__ticks")).toHaveCount(0);
  for (const camera of ["Gegenseite", "Schräg", "Vorne"]) { await button(camera).tap(); await expect(button(camera)).toHaveAttribute("aria-pressed", "true"); }

  await button("Zurück").tap();
  await expect(page.getByRole("heading", { name: "Figurengalerie", exact: true })).toBeVisible();
  expect(new Set(packs)).toEqual(new Set(["fight_anims.glb", "mc_goldie.fight.glb"]));
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: Spezialangriffe, Ultis und Fatalities beider Fraktionen mit Effekten und Gegner über die ganze Zeitleiste, beides abschaltbar", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(180000); // Dutzende Standbilder nacheinander, ohne Grafikkarte langsam.
  const { errors, packs, button, stage, slider, tab, group, choose, figure, contacts, phase, at } = await openPilot(page);
  const all = [["Garde", "Goldtaler", "goldCoin"], ["Garde", "Goldbann", "goldBind"], ["Garde", "Goldschild", "goldShield"], ["Garde", "Kronensturz", "goldCrown"], ["Garde", "Goldsturz", "goldDive"], ["Garde", "Goldstatue", "goldStatue"],
    ["Schatten", "Schattenklinge", "shadowBlade"], ["Schatten", "Schattenkette", "chainHook"], ["Schatten", "Schattenschritt", "shadowStep"], ["Schatten", "Schattensprung", "portKick"], ["Schatten", "Sichelrutsch", "shadowSlide"], ["Schatten", "Schattenfontäne", "shadowGeyser"],
    ["Garde", "Goldene Faust", "goldFist"], ["Garde", "Amboss der Sonne", "sunAnvil"], ["Schatten", "Nacht der tausend Klingen", "thousandBlades"], ["Garde", "Goldene Statue", "statueFinish"], ["Schatten", "Tausend Schatten", "thousandShadows"], ["Schatten", "Galgen", "shadowMaw"],
    ["Bewegung", "Vorstoß", "dashStep"], ["Bewegung", "Ausweichschritt", "backStep"]] as const;
  for (const [theme, name, id] of all) {
    await choose(theme, name);
    // Two fatalities open with the scene of the games; here the one they had before.
    const old = ["statueFinish", "shadowMaw"].includes(id), shown = `rig_mc_goldie:${old ? "vorher" : "spiel"}:${id}`;
    if (old) { await tab("Fassung"); await group("Fassung").getByRole("button", { name: /^Vorher/ }).tap(); }
    await expect(stage).toHaveAttribute("data-effect", `Effekt ${id}`);
    await expect(stage).toHaveAttribute("data-figures", ["goldStatue", "dashStep", "backStep"].includes(id) ? shown : `${shown} rig_malik:ziel`);
    await button("Pause").tap();
    const last = Number(await slider.getAttribute("max"));
    for (const part of [.1, .2, .3, .45, .7, 1]) await at(Math.round(last * part));
  }
  // The caught blow: shield, counter and fall are marked, and the picture stops where the counter lands.
  await choose("Garde", "Goldschild");
  await expect(page.locator(".combat-pilot__ticks li")).toHaveText([/^Schild steht/, /^Abgefangen, Konter/, /^Gegner fällt/, /^Konter endet/]);
  await button("Pause").tap();
  await at(10);
  await expect(phase).toHaveText("Abgefangen, Konter");
  await page.screenshot({ path: info.outputPath("pilot-goldschild.png") });
  await choose("Schatten", "Schattenklinge");
  await expect(contacts).toHaveCount(1);

  await tab("Ansicht");
  await button("Gegner").tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:spiel:shadowBlade");
  await button("Effekte").tap();
  await expect(button("Effekte")).toHaveAttribute("aria-pressed", "false");
  await expect(stage).not.toHaveAttribute("data-effect", /./);
  await button("Effekte").tap();
  await button("Gegner").tap();
  await expect(stage).toHaveAttribute("data-effect", "Effekt shadowBlade");

  // The other skeleton plays them from its own pack.
  await figure("Wikinger Max");
  await expect(stage).toHaveAttribute("data-figures", "rig_max:spiel:shadowBlade rig_malik:ziel");
  for (const [theme, name, id] of all.filter(a => ["goldCrown", "shadowSlide", "shadowStep"].includes(a[2]))) {
    await choose(theme, name);
    await expect(stage).toHaveAttribute("data-effect", `Effekt ${id}`);
    await button("Pause").tap();
    await at(11);
    await page.screenshot({ path: info.outputPath(`pilot-max-${id}.png`) });
  }
  await choose("Schatten", "Schattenfontäne");
  await expect(stage).toHaveAttribute("data-figures", "rig_max:spiel:shadowGeyser rig_malik:ziel");
  expect(packs).toContain("max_fight.glb");
  await tab("Fassung");
  await group("Fassung").getByRole("button", { name: /^Vorher/ }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:vorher:sunQuake");
  await group("Fassung").getByRole("button", { name: /^Im Spiel/ }).tap();
  await group("Daneben zeigen").getByRole("button", { name: /^Vorher/ }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:vorher:sunQuake rig_max:spiel:shadowGeyser rig_malik:ziel");
  await expect(stage).toHaveAttribute("data-effect", "Effekt shadowGeyser");
  await group("Daneben zeigen").getByRole("button", { name: "Nichts", exact: true }).tap();

  // The Sichelmond has two blows and its effect on every skeleton, the one of The Hot Mili included; the clip it borrowed before is the old one.
  await choose("Schatten", "Sichelmond");
  for (const [name, id] of [["The Hot Mili", "lab_mili"], ["Wikinger Max", "rig_max"], ["MC Goldie", "lab_goldie_forge"]]) {
    await figure(name);
    await expect(stage).toHaveAttribute("data-figures", `${id}:spiel:shadowMoon rig_malik:ziel`, { timeout: 30000 });
    await expect(stage).toHaveAttribute("data-effect", "Effekt shadowMoon");
    await expect(contacts).toHaveCount(2);
    await button("Pause").tap();
    const last = Number(await slider.getAttribute("max"));
    for (const part of [.1, .2, .3, .45, .7, 1]) await at(Math.round(last * part));
    await at(20);
    await page.screenshot({ path: info.outputPath(`pilot-sichelmond-${id}.png`) });
  }
  expect(packs.filter(p => p.startsWith("combat-pilot7"))).toEqual([]);
  await tab("Fassung");
  await expect(group("Fassung").getByRole("button")).toHaveText([/^Im Spiel/, /^Vorher/]);
  await expect(page.getByText("wartet auf Abnahme")).toHaveCount(0);
  await group("Fassung").getByRole("button", { name: /^Vorher/ }).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_goldie_forge:vorher:meteorHammer");
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: acht Spezialangriffe mit eigener Bewegung neben der geliehenen, je Skelett und bei The Hot Mili", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(180000); // Dutzende Standbilder nacheinander, ohne Grafikkarte langsam.
  const { errors, packs, button, stage, slider, tab, group, choose, figure, contacts, at } = await openPilot(page);
  const versions = group("Fassung").getByRole("button"), beside = group("Daneben zeigen");
  const own = [["Garde", "Goldtaler", "goldCoin"], ["Garde", "Goldschild", "goldShield"], ["Garde", "Kronensturz", "goldCrown"], ["Schatten", "Schattenklinge", "shadowBlade"], ["Schatten", "Schattenschritt", "shadowStep"], ["Schatten", "Sichelrutsch", "shadowSlide"]];
  const hers = [["Flammen", "Flammenhaken", "fireHook"], ["Flammen", "Sternschnuppe", "fireStar"]];
  for (const [name, id, list, fire] of [["Wikinger Max", "rig_max", own, ""], ["The Hot Mili", "lab_mili", hers, "Feuer"]] as const) {
    await figure(name);
    for (const [theme, label, key] of list) {
      await choose(theme, label);
      // It opens as the games play it, with effect and opponent.
      await expect(stage).toHaveAttribute("data-figures", `${id}:spiel:${key} rig_malik:ziel`, { timeout: 30000 });
      await expect(stage).toHaveAttribute("data-effect", `Effekt ${key}`);
      await expect(contacts).toHaveCount(1);
      await tab("Fassung");
      await expect(versions).toHaveText([/^Im Spiel\d+ ms/, /^Vorhergeliehene Bewegung/]);
      await expect(page.getByText("wartet auf Abnahme")).toHaveCount(0);
      // What the games played before, with the effect they showed and the same moments of the rules.
      await versions.last().tap();
      await expect(stage).toHaveAttribute("data-figures", `${id}:vorher:${key} rig_malik:ziel`);
      await expect(stage).toHaveAttribute("data-effect", fire ? /uppercut|goldDive/ : `Effekt ${key}`);
      await expect(contacts).toHaveCount(1);
      await versions.first().tap();
      // Side by side: effect and opponent belong to the one of the games.
      await beside.getByRole("button", { name: /^Vorher/ }).tap();
      await expect(stage).toHaveAttribute("data-figures", `${id}:vorher:${key} ${id}:spiel:${key} rig_malik:ziel`);
      await button("Pause").tap();
      const last = Number(await slider.getAttribute("max")), heights = new Set<number>();
      for (const frame of [...[.1, .25, .5, 1].map(part => Math.round(last * part)), 5, 7]) { await at(frame); heights.add(Math.round((await stage.boundingBox())!.height)); }
      expect([...heights], "Die Bühne behält ihre Höhe, auch bei langen Marken").toHaveLength(1);
      await page.screenshot({ path: info.outputPath(`pilot-eigene-${key}.png`) });
      await beside.getByRole("button", { name: "Nichts", exact: true }).tap();
    }
  }
  expect(packs.filter(p => p.startsWith("combat-pilot8"))).toEqual([]);
  // The movement of its own keeps its grade; what was borrowed has none, beside it either.
  await beside.getByRole("button", { name: /^Vorher/ }).tap();
  await tab("Bewerten");
  await expect(group("Fassung bewerten")).toHaveCount(0);
  await button("Note 5 von 5").tap();
  await expect(button("Note 5 von 5")).toHaveAttribute("aria-pressed", "true");
  await tab("Auswahl");
  await expect(page.locator(".combat-pilot button", { hasText: "Sternschnuppe" })).toContainText("Note 5");
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: Fassungen laden erst auf Wahl und stehen auf beiden Skeletten nebeneinander, Noten bleiben je Fassung", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  // Grades from the time of the stages, under their old keys.
  await page.addInitScript(() => {
    if (localStorage.getItem("gsg-combat-pilot-ratings")) return;
    localStorage.setItem("gsg-combat-pilot-ratings", JSON.stringify({ roundhouseKick: { score: 2, speed: 1 }, "codex:roundhouseKick": { score: 5, speed: 1, note: "So lassen" } }));
    localStorage.setItem("gsg-combat-pilot5-ratings", JSON.stringify({ "paar:throwOver": { score: 4, speed: .8 } }));
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const { errors, packs, button, stage, pilot, tab, group, clips, choose, figure } = await openPilot(page);
  await choose("Würfe", "Wurf über");
  await expect(clips.filter({ hasText: "Wurf über" })).toContainText("Note 4");

  // The round kick of the games is the Codex version; the first one loads once it is wanted.
  await choose("Tritte", "Rundtritt");
  await expect(clips.filter({ hasText: "Rundtritt" })).toContainText("Note 5");
  await tab("Fassung");
  const version = group("Fassung").getByRole("button"), beside = group("Daneben zeigen").getByRole("button");
  await expect(version).toHaveText([/^Im Spiel/, /^Erste Fassung/]);
  expect(packs.filter(f => f.includes("pilot"))).toEqual([]);
  await beside.filter({ hasText: "Erste Fassung" }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:erste:roundhouseKick rig_mc_goldie:spiel:roundhouseKick");
  await expect(stage).toHaveAttribute("data-layout", "cols");
  await expect(page.locator(".combat-pilot__panes span")).toHaveText(["Erste Fassung", "Im Spiel"]);
  expect(packs.filter(f => f.includes("pilot"))).toEqual(["combat-pilot.kit.glb"]);
  await button(/^Gleiche Phase/).tap();
  await expect(button(/^Gleiche Phase/)).toHaveAttribute("aria-pressed", "true");
  await button("80 % Tempo").tap();
  await tab("Bewerten");
  const rated = group("Fassung bewerten").getByRole("button");
  await expect(rated).toHaveText([/^Im SpielNote 5/, /^Erste FassungNote 2/]);
  await expect(page.getByLabel("Anmerkung")).toHaveValue("So lassen");
  await rated.filter({ hasText: "Erste Fassung" }).tap();
  await expect(button("Note 2 von 5")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Anmerkung")).toHaveValue("");
  await button("Note 3 von 5").tap();
  await page.getByLabel("Anmerkung").fill("Zu weich | im Stand");
  await button("Bewertungen kopieren").tap();
  await expect(page.getByText("Als Tabelle kopiert.")).toBeVisible();
  const table = await page.evaluate(() => navigator.clipboard.readText());
  expect(table).toContain("| Rundtritt | `roundhouseKick` | Im Spiel | 5 | 100 % | So lassen |");
  expect(table).toContain("| Rundtritt | `roundhouseKick` | Erste Fassung | 3 | 80 % | Zu weich / im Stand |");
  expect(table).toContain("| Wurf über die Schulter | `paar:throwOver` | Im Spiel | 4 | 80 % |  |");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gsg-combat-pilot-ratings")!).roundhouseKick.score)).toBe(3);

  // The blow with the most versions: five, down to the one before the pilot; the comparison stays while stepping on.
  await choose("Schläge", "Aufwärtshaken");
  await tab("Fassung");
  await expect(version).toHaveText([/^Im Spiel/, /^Zweite Fassung/, /^Codex/, /^Erste Fassung/, /^Vorher/]);
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:erste:uppercut rig_mc_goldie:spiel:uppercut");
  await figure("Wikinger Max");
  await expect(stage).toHaveAttribute("data-figures", "rig_max:erste:uppercut rig_max:spiel:uppercut");
  await tab("Fassung");
  for (const [name, id, pack] of [["Zweite Fassung", "zweite", "combat-pilot4.max.glb"], ["Codex", "codex", "combat-pilot-codex.max.glb"], ["Vorher", "vorher", "combat.max.glb"]]) {
    await beside.filter({ hasText: name }).tap();
    await expect(stage).toHaveAttribute("data-figures", new RegExp(`^rig_max:${id}:\\S+ rig_max:spiel:uppercut$`));
    expect(packs).toContain(pack);
  }
  await page.screenshot({ path: info.outputPath("pilot-vergleich-max.png") });
  await version.filter({ hasText: "Vorher" }).tap();
  await expect(pilot).toHaveAttribute("data-against", "");
  await tab("Bewerten");
  await expect(page.getByText("Die Fassung vor dem Pilot wird nicht bewertet.")).toBeVisible();
  await tab("Fassung");
  await button("Nächste Animation").tap();
  await expect(pilot).toHaveAttribute("data-version", "spiel");
  await expect(pilot).toHaveAttribute("data-item", "jabRun");

  // Everything stays reachable on a small phone and in landscape; nothing runs out of the side.
  for (const [width, height] of [[320, 568], [915, 412]]) {
    await page.setViewportSize({ width, height });
    for (const part of [button("80 % Tempo"), button("Neustart"), button("Nächste Animation"), ...await page.getByRole("tab").all()]) await expect(part).toBeInViewport({ ratio: 1 });
    for (const name of ["Auswahl", "Fassung", "Figur", "Ansicht", "Bewerten"]) {
      await tab(name);
      expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(".combat-pilot__transport, .combat-pilot__panel, .combat-pilot__tabs")].filter(el => el.scrollWidth > el.clientWidth).length), `${width} ${name}`).toBe(0);
      expect(await page.locator(".combat-pilot button:visible, .combat-pilot [role=tab]:visible").evaluateAll(all => all.filter(b => { const r = b.getBoundingClientRect(); return r.width < 43.9 || r.height < 43.9; }).map(b => b.textContent)), `${width} ${name}`).toEqual([]);
    }
    await tab("Auswahl");
    await page.screenshot({ path: info.outputPath(`pilot-${width}.png`) });
  }
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: Schlagfolgen gegen ein reagierendes Ziel, Abstand je Treffer, ältere Fassungen der ganzen Folge", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const { errors, packs, button, stage, tab, choose, figure, contacts, at } = await openPilot(page);
  await choose("Kombos", "Jab → Gerade → Haken");
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:spiel:jabCrossHook rig_malik:spiel:ziel:jabCrossHook");
  await expect(contacts).toHaveCount(3);
  // The target stands where each hit just lands (measured on the shown bodies) and only ever slides back.
  await expect(stage).toHaveAttribute("data-spacing", /^\d\.\d{3} \d\.\d{3} \d\.\d{3}$/);
  for (const gap of (await stage.getAttribute("data-spacing"))!.split(" ").map(Number)) expect(gap).toBeGreaterThan(.6);
  await tab("Ansicht");
  await button("Gegner").tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:spiel:jabCrossHook");
  await expect(stage).not.toHaveAttribute("data-spacing", /./);
  // Bodies are solid unless switched off, which shows the clips as they are.
  await button("Feste Körper").tap();
  await expect(button("Feste Körper")).toHaveAttribute("aria-pressed", "false");
  await button("Feste Körper").tap();
  await button("Gegner").tap();

  // Every sequence runs with its target.
  for (const [name, id, hits] of [["Jab → Gerade → Aufwärtshaken", "jabCrossUppercut", 3], ["Jab → Gerade → Rundtritt", "jabCrossRoundhouse", 3], ["Gerade → Aufwärtshaken", "crossUppercut", 2], ["Haken → Aufwärtshaken", "hookUppercut", 2], ["Haken → Rempler", "hookCheck", 2],
    ["Laufschlag → Gerade", "runJabCross", 2], ["Hammerfaust gegen Ziel", "hammerHit", 1], ["Aufladen gegen Deckung", "chargeBreak", 1], ["Tief, dann hoch", "lowHigh", 2]] as const) {
    await choose("Kombos", name);
    await expect(stage).toHaveAttribute("data-figures", `rig_mc_goldie:spiel:${id} rig_malik:spiel:ziel:${id}`);
    await expect(contacts).toHaveCount(hits);
    // The shoulder charge hits with the body: no limb to measure, the target keeps a fixed distance.
    if (id === "hookCheck") await expect(stage).not.toHaveAttribute("data-spacing", /./);
    else await expect(stage).toHaveAttribute("data-spacing", new RegExp(`^\\d\\.\\d{3}( \\d\\.\\d{3}){${hits - 1}}$`));
  }
  // Low, then high: the target blocks low, stands up, is knocked down and gets up again.
  await tab("Bewerten");
  await expect(page.getByText("Tiefe Deckung, zwischen den Treffern Kampfhaltung")).toBeVisible();
  await button("Pause").tap();
  for (const [frame, name] of [[7, "tief"], [28, "hoch"], [60, "aufstehen"]] as const) { await at(frame); await page.screenshot({ path: info.outputPath(`pilot-folge-${name}.png`) }); }

  await figure("Wikinger Max");
  await expect(stage).toHaveAttribute("data-figures", /^rig_max:spiel:lowHigh \S+:spiel:ziel:lowHigh$/);
  expect(packs.filter(f => f.includes("pilot"))).toEqual([]);
  await tab("Fassung");
  await button(/^Codex/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^rig_max:codex:lowHigh \S+:codex:ziel:lowHigh$/);
  await expect(stage).toHaveAttribute("data-spacing", /^\d\.\d{3} \d\.\d{3}$/);
  await button(/^Erste Fassung/).tap();
  await expect(stage).toHaveAttribute("data-figures", /^rig_max:erste:lowHigh \S+:erste:ziel:lowHigh$/);
  expect(new Set(packs.filter(f => f.includes("pilot")))).toEqual(new Set(["combat-pilot2-codex.max.glb", "combat-pilot2.max.glb", "combat-pilot2-codex.kit.glb", "combat-pilot2.kit.glb"]));
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: Würfe und Fatality zu zweit, Entwürfe laden erst auf Wahl als Figur oder Gegner", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const { errors, packs, button, stage, tab, group, choose, figure, at } = await openPilot(page);
  await choose("Garde", "Meteorhammer");
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:spiel:meteorHammer");
  await expect(stage).toHaveAttribute("data-effect", /./);
  await choose("Garde", "Nägel mit Köpfen");
  await expect(stage).toHaveAttribute("data-figures", "rig_mc_goldie:spiel:nailStrike rig_malik:spiel:nailVictim");
  expect(packs.filter(f => /forge|kroesus/.test(f))).toEqual([]);
  await figure("TheGoldenSchmidt (neu)");
  await group("Gegner").getByRole("button", { name: "Krösus", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_schmidt_forge:spiel:nailStrike lab_kroesus:spiel:nailVictim", { timeout: 30000 });
  expect(new Set(packs.filter(f => /forge|kroesus/.test(f)))).toEqual(new Set(["schmidt_forge.glb", "kroesus.glb"]));
  await button("Pause").tap();
  for (const [frame, name] of [[52, "hammer"], [104, "kopf"], [138, "trophaee"]] as const) { await at(frame); await page.screenshot({ path: info.outputPath(`pilot-fatality-${name}.png`) }); }
  for (const [name, attacker, victim] of [["Wurf über die Schulter", "throwOver", "thrown"], ["Wurf nach vorn", "throwPush", "thrownPush"]]) {
    await choose("Würfe", name);
    await expect(stage).toHaveAttribute("data-figures", `lab_schmidt_forge:${attacker} lab_kroesus:${victim}`);
    await expect(page.locator(".combat-pilot__ticks li")).toHaveText([/^Griff/, /^Losgelassen/]);
    await button("Pause").tap();
    await at(10);
    await page.screenshot({ path: info.outputPath(`pilot-${attacker}.png`) });
  }
  await tab("Bewerten");
  await button("Note 4 von 5").tap();
  await expect(page.getByText(/^1 Bewertung,/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: Galgen und Goldene Statue wie im Spiel, daneben die früheren Szenen, mit wählbarem Gegner, eigener Note und reduzierter Bewegung", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(180000); // Zerlegen und Partikel ohne Grafikkarte.
  const { errors, packs, button, stage, slider, tab, group, choose, figure, contacts, phase, at } = await openPilot(page);
  const ticks = page.locator(".combat-pilot__ticks li"), title = page.locator(".combat-pilot__bar strong");
  const scenes = [
    { theme: "Garde", name: "Goldene Statue", scene: "goldPour", clips: ["pourStrike", "pourVictim"], old: ["Goldene Statue", "statueFinish"], blows: 3, first: 116, stops: [[50, "guss"], [118, "schlag"], [147, "zerplatzt"], [176, "stiefel"]], marks: [/^Schlag 1/, /^Auf den Knien/, /^Gold fließt/, /^Erstarrt/, /^Hammer/] },
    { theme: "Schatten", name: "Galgen", scene: "gallows", clips: ["gallowsStrike", "gallowsVictim"], old: ["Schattenschlund", "shadowMaw"], blows: 4, first: 101, stops: [[43, "schlinge"], [122, "schlag"], [139, "bein"], [176, "zerplatzt"]], marks: [/^Galgen steht/, /^Schlinge zu/, /^Taucht wieder auf/, /^Keule/] }
  ] as const;
  for (const { theme, name, scene, clips, old, blows, first, stops, marks } of scenes) {
    await choose(theme, name);
    await expect(stage).toHaveAttribute("data-figures", `rig_mc_goldie:spiel:${clips[0]} rig_malik:spiel:${clips[1]}`, { timeout: 30000 });
    await expect(stage).toHaveAttribute("data-effect", `Fatality ${scene}`);
    await expect(contacts).toHaveCount(blows);
    for (const mark of marks) await expect(ticks.filter({ hasText: mark })).toHaveCount(1);
    await button("Pause").tap();
    for (const [frame, shot] of stops) { await at(frame); await page.screenshot({ path: info.outputPath(`pilot-${scene}-${shot}.png`) }); }
    await at(Number(await slider.getAttribute("max"))); await at(first);
    await expect(phase).toHaveText("Schlag 1");
    // The old version keeps its name and its scene.
    await tab("Fassung");
    await expect(group("Fassung").getByRole("button")).toHaveText([/^Im Spiel/, /^Vorher/]);
    await expect(page.getByText("Nebeneinander laufen sie nicht")).toBeVisible();
    await group("Fassung").getByRole("button", { name: /^Vorher/ }).tap();
    await expect(title).toHaveText(old[0]);
    await expect(stage).toHaveAttribute("data-effect", `Effekt ${old[1]}`);
    await group("Fassung").getByRole("button", { name: /^Im Spiel/ }).tap();
    await expect(title).toHaveText(name);
    await expect(stage).toHaveAttribute("data-effect", `Fatality ${scene}`);
    await tab("Bewerten");
    await button("Note 5 von 5").tap();
  }
  expect(new Set(packs.filter(p => p.startsWith("combat-pilot")))).toEqual(new Set());
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("gsg-combat-pilot9-ratings") ?? "{}"))).toMatchObject({ "paar:goldPour": expect.anything(), "paar:gallows": expect.anything() });

  // Without effects both figures stay whole; with them the choice of the opponent holds for both scenes.
  await tab("Ansicht");
  await button("Effekte").tap();
  await expect(stage).not.toHaveAttribute("data-effect", /./);
  await button("Effekte").tap();
  await figure("Wikinger Max");
  await group("Gegner").getByRole("button", { name: "Krösus", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", "rig_max:spiel:gallowsStrike lab_kroesus:spiel:gallowsVictim", { timeout: 30000 });
  await expect(stage).toHaveAttribute("data-effect", "Fatality gallows");
  await button("Pause").tap(); await at(178);
  await page.screenshot({ path: info.outputPath("pilot-gallows-kroesus.png") });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await choose("Garde", "Goldene Statue");
  await expect(stage).toHaveAttribute("data-figures", "rig_max:spiel:pourStrike lab_kroesus:spiel:pourVictim");
  await expect(stage).toHaveAttribute("data-effect", "Fatality goldPour");
  expect(errors).toEqual([]);
});

test("Kampf-Pilot: The Hot Mili mit den Flammen ihrer Fraktion, Gegnern, die darauf antworten, und ihrer Fatality, dazu dieselben Themen aus ihrem eigenen Paket", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  test.setTimeout(180000); // Dutzende Standbilder nacheinander, ohne Grafikkarte langsam.
  const { errors, packs, button, stage, pilot, tab, clips, group, choose, figure, at } = await openPilot(page);
  expect(packs).not.toContain("mili.fight.glb");
  await figure("The Hot Mili");
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:spiel:goldCoin rig_malik:ziel", { timeout: 30000 });
  expect(packs).toContain("mili.fight.glb");
  await tab("Auswahl");
  const themes = group("Thema").getByRole("button");
  await expect(themes).toHaveText(["Flammen", "Garde", "Schatten", "Schläge", "Tritte", "Luft", "Kombos", "Würfe", "Bewegung", "Abwehr", "Treffer"]);
  for (const theme of await themes.all()) await expect(theme).toBeInViewport({ ratio: 1 });
  await themes.first().tap();
  await expect(clips).toHaveText([/^Feuerball/, /^Giftwolke, schnell/, /^Giftwolke/, /^Glutsprung/, /^Feuerring/, /^Flammenhaken/, /^Sternschnuppe/, /^Meteorschlag/, /^Umarmung der Hölle/, /^Brennender Luftkuss/]);
  await page.screenshot({ path: info.outputPath("mili-flammen.png") });

  // Her own clips come with her fire; those that hit someone have an opponent who answers.
  for (const [theme, name, id] of [["Flammen", "Feuerball", "fireBall"], ["Flammen", "Glutsprung", "fireLeap"], ["Flammen", "Meteorschlag", "meteorHammer"], ["Würfe", "Glutwurf", "throwPush"]]) {
    await choose(theme, name);
    await expect(stage).toHaveAttribute("data-figures", `lab_mili:spiel:${id} rig_malik:ziel`, { timeout: 30000 });
    await expect(stage).toHaveAttribute("data-effect", new RegExp(id));
  }
  expect(packs.filter(f => f.startsWith("mili-foe"))).toEqual(["mili-foe.kit.glb"]);
  // Her ulti takes two and brings lava, claws and slabs, over the whole timeline.
  await choose("Flammen", "Umarmung der Hölle");
  await expect(stage).toHaveAttribute("data-effect", "Effekt hellEmbrace");
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:spiel:hellEmbrace rig_malik:ziel");
  await button("Pause").tap();
  for (const [frame, name] of [[30, "klauen"], [49, "gequetscht"], [68, "boden"], [105, "hinaus"]] as const) { await at(frame); await page.screenshot({ path: info.outputPath(`mili-ulti-${name}.png`) }); }
  await choose("Tritte", "Flammenrad");
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:spiel:roundhouseKick");
  await expect(stage).toHaveAttribute("data-effect", /roundhouseKick/);
  await button("Pause").tap();
  await at(11);
  await page.screenshot({ path: info.outputPath("mili-flammenrad.png") });
  await tab("Fassung");
  await expect(page.getByText("Flammenrad gibt es nur in dieser Fassung.")).toBeVisible();

  // The poison cloud on the opponent of one's choice; without opponent and without effects the clip stays.
  await choose("Flammen", "Giftwolke$");
  await button("Pause").tap();
  for (const [frame, name] of [[42, "wolke"], [96, "umgekippt"], [156, "benebelt"]] as const) { await at(frame); await page.screenshot({ path: info.outputPath(`mili-gift-${name}.png`) }); }
  await tab("Figur");
  await group("Gegner").getByRole("button", { name: "Krösus", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:spiel:gasCloud lab_kroesus:ziel", { timeout: 30000 });
  expect(packs).toContain("mili-foe.max.glb");
  await tab("Ansicht");
  await button("Gegner").tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:spiel:gasCloud");
  await button("Effekte").tap();
  await expect(stage).not.toHaveAttribute("data-effect", /./);
  await button("Effekte").tap();
  await button("Gegner").tap();

  // Her fatality on both skeletons; going back in time brings the burnt one back.
  await choose("Flammen", "Brennender Luftkuss");
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:kissStrike lab_kroesus:neu:kissVictim", { timeout: 30000 });
  await tab("Figur");
  await group("Gegner").getByRole("button", { name: "Malik", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:neu:kissStrike rig_malik:neu:kissVictim");
  await expect(stage).toHaveAttribute("data-effect", /fireKiss/);
  await expect(page.locator(".combat-pilot__ticks li")).toHaveText([/^Pups/, /^Luftkuss/, /^Explosion/, /^Nur noch Knochen/, /^Fällt zusammen/]);
  await button("Pause").tap();
  for (const [frame, name] of [[68, "kuss"], [105, "brennt"], [135, "skelett"], [185, "haufen"], [10, "zurueck"]] as const) { await at(frame); await page.screenshot({ path: info.outputPath(`mili-fatality-${name}.png`) }); }

  await tab("Auswahl");
  await button("Kombos").tap();
  await expect(clips).toHaveCount(3);
  for (const [name, id] of [["Glutstoß → Stichflamme", "flamme"], ["Backpfeife → Flammenrad", "rad"]]) {
    await choose("Kombos", name);
    await expect(stage).toHaveAttribute("data-figures", `lab_mili:spiel:${id} rig_malik:spiel:ziel:${id}`);
    await expect(stage).toHaveAttribute("data-effect", /./);
  }
  for (const [theme, name, id] of [["Garde", "Kronensturz", "goldCrown"], ["Schatten", "Sichelrutsch", "shadowSlide"], ["Schatten", "Schattenkette", "chainHook"]]) {
    await choose(theme, name);
    await expect(stage).toHaveAttribute("data-effect", `Effekt ${id}`);
    await expect(stage).toHaveAttribute("data-figures", `lab_mili:spiel:${id} rig_malik:ziel`);
  }

  // Her own theme and sequences end with her: the next figure gets the first theme or the theme's first one, from its own pack.
  await choose("Kombos", "Glutstoß");
  await figure("Wikinger Max");
  await expect(stage).toHaveAttribute("data-figures", "rig_max:spiel:jabCrossHook rig_malik:spiel:ziel:jabCrossHook");
  await tab("Auswahl");
  await expect(clips).toHaveCount(10);
  await figure("The Hot Mili");
  await choose("Flammen", "Feuerball");
  await figure("Wikinger Max");
  await expect(pilot).toHaveAttribute("data-theme", "garde");
  await expect(stage).toHaveAttribute("data-figures", "rig_max:spiel:goldCoin rig_malik:ziel");

  // From her page in the gallery the pilot opens with her and her fire at once.
  await page.goBack();
  await button("The Hot Mili").tap();
  await button(/^Kampf-Pilot öffnen/).tap();
  await expect(stage).toHaveAttribute("data-figures", "lab_mili:spiel:fireBall rig_malik:ziel", { timeout: 30000 });
  await expect(pilot).toHaveAttribute("data-theme", "flammen");
  expect(errors).toEqual([]);
});

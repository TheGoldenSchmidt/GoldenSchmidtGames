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
  // The test owner is an admin: the drafts include hot Mili (developers do not see her, see below).
  await expect(picks).toHaveCount(17);
  await expect(page.getByRole("group", { name: "Eigene Figuren" }).getByRole("button").first()).toHaveAccessibleName("MC Goldie");
  await expect(page.getByRole("group", { name: "Eigene Figuren" }).getByRole("button").nth(1)).toHaveAccessibleName("Lil Schmidt");
  await expect(page.getByRole("group", { name: "Entwürfe" }).getByRole("button")).toHaveText(["Wikinger Max (Claude)", "Wikinger Max (Q-Kopf)", "hot Mili (Claude)", "hot Mili (Codex)"]);
  await expect(page.getByRole("group", { name: "Basismenschen" }).getByRole("button")).toHaveCount(6);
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

  await page.getByRole("button", { name: "Lil Schmidt" }).tap();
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
  await page.getByRole("button", { name: "Glubschi" }).tap();
  await expect(stage).toHaveAttribute("data-character", "rig_glubschi");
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
  // hot Mili (admins only): Codex' body on the prototype skeleton with breast bones, Claude's clips, Quaternius transferred.
  // Files with embedded images must load without blob: URLs (the CSP blocks them, the figure would stay white).
  const blocked: string[] = [];
  page.on("console", message => { if (/Content Security Policy/i.test(message.text())) blocked.push(message.text()); });
  // The chosen style goes along: Mili's own Quaternius file loads (not Max's).
  const miliStyle = page.waitForResponse(response => response.url().includes("/models/lab/mili.quaternius.glb"));
  await page.getByRole("button", { name: "hot Mili (Claude)" }).tap();
  await expect(stage).toHaveAttribute("data-character", "lab_mili", { timeout: 20000 });
  await miliStyle;
  await expect(stage).toHaveAttribute("data-style", "quaternius", { timeout: 20000 });
  await expect(page.locator(".figure-clip")).toHaveCount(23);
  await expect(page.locator(".figure-facts")).toContainText("Nur für Admins: in dieser Galerie und in der Figurenwahl der Spiele, auch in Unity");
  await expect(page.locator(".figure-facts")).toContainText("Codex’ Fassung");
  await expect(page.locator(".figure-facts")).toContainText("Hazel Hair");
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
  // Her looks: dress or bikini, the colours for both; face, hairstyle and hair colour apart; the animation keeps running. Each outfit
  // stays within the phone budget (the stats count only what shows).
  const looks = page.locator(".figure-card").filter({ has: page.getByRole("heading", { name: "Aussehen" }) });
  const triangles = async () => Number(((await page.locator(".figure-facts").textContent()) ?? "").match(/([\d.]+) Dreiecke/)?.[1].replace(/\./g, ""));
  await expect(looks.getByRole("group", { name: "Kleidung" }).getByRole("button")).toHaveText(["Kleid", "Bikini"]);
  await expect(looks.getByRole("group", { name: "Haarfarbe" }).getByRole("button")).toHaveText(["Braun", "Blond", "Honigblond"]);
  await expect(looks.getByRole("group", { name: "Gesicht" }).getByRole("button")).toHaveText(["Foto", "Claude", "Codex"]);
  await expect(looks.getByRole("group", { name: "Frisur" }).getByRole("button")).toHaveText(["Bob", "Offen", "Zopf"]);
  await expect(looks.getByRole("group", { name: "Farbe", exact: true }).getByRole("button")).toHaveCount(7);
  await expect(stage).toHaveAttribute("data-look", "kleidung=kleid farbe=mandarine gesicht=foto frisur=bob haar=braun");
  const inDress = await triangles();
  expect(inDress).toBeLessThanOrEqual(45000);
  await looks.getByRole("button", { name: "Bikini" }).tap();
  await looks.getByRole("button", { name: "Pink" }).tap();
  await looks.getByRole("button", { name: "Blond", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-look", "kleidung=bikini farbe=pink gesicht=foto frisur=bob haar=blond");
  await expect(looks.getByRole("button", { name: "Pink" })).toHaveAttribute("aria-pressed", "true");
  await expect(looks.getByRole("heading", { name: /^Farbe/ })).toContainText("Pink");
  await expect(stage).toHaveAttribute("data-loop", "jog");
  await expect.poll(triangles).not.toBe(inDress);
  expect(await triangles()).toBeLessThanOrEqual(45000);
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("galerie-mili-bikini.png") });
  await looks.screenshot({ path: info.outputPath("galerie-mili-aussehen.png") });
  await looks.getByRole("button", { name: "Kleid" }).tap();
  await looks.getByRole("button", { name: "Blau" }).tap();
  await expect(stage).toHaveAttribute("data-look", "kleidung=kleid farbe=blau gesicht=foto frisur=bob haar=blond");
  await expect.poll(triangles).toBe(inDress);
  // Codex' face and ponytail, each chosen on its own, in his honey blond.
  await looks.getByRole("button", { name: "Codex" }).tap();
  await expect(stage).toHaveAttribute("data-look", "kleidung=kleid farbe=blau gesicht=codex frisur=bob haar=blond");
  await looks.getByRole("button", { name: "Zopf" }).tap();
  await looks.getByRole("button", { name: "Honigblond" }).tap();
  await expect(stage).toHaveAttribute("data-look", "kleidung=kleid farbe=blau gesicht=codex frisur=zopf haar=honig");
  await expect.poll(triangles).not.toBe(inDress);
  expect(await triangles()).toBeLessThanOrEqual(45000);
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("galerie-mili-codex-gesicht.png") });
  // Claude's face with the loose hair, then back to the face and bob after the photo, in brown.
  await looks.getByRole("button", { name: "Claude" }).tap();
  await looks.getByRole("button", { name: "Offen" }).tap();
  await expect(stage).toHaveAttribute("data-look", "kleidung=kleid farbe=blau gesicht=claude frisur=offen haar=honig");
  expect(await triangles()).toBeLessThanOrEqual(45000);
  await looks.getByRole("button", { name: "Foto" }).tap();
  await looks.getByRole("button", { name: "Bob" }).tap();
  await looks.getByRole("button", { name: "Braun", exact: true }).tap();
  await expect(stage).toHaveAttribute("data-look", "kleidung=kleid farbe=blau gesicht=foto frisur=bob haar=braun");
  expect(await triangles()).toBeLessThanOrEqual(45000);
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
  // Codex Mili has her own file, all game states, the full jump and two gestures.
  await page.getByRole("button", { name: "hot Mili (Codex)" }).tap();
  await expect(stage).toHaveAttribute("data-character", "lab_mili_codex", { timeout: 30000 });
  await expect(styles).toHaveCount(0);
  await expect(page.locator(".figure-facts")).toContainText("61 Knochen");
  await expect(looks.getByRole("group", { name: "Frisur" }).getByRole("button")).toHaveText(["Braun offen", "Blonder Zopf"]);
  await expect(stage).toHaveAttribute("data-look", "haar=braun");
  await looks.getByRole("button", { name: "Blonder Zopf" }).tap();
  await expect(stage).toHaveAttribute("data-look", "haar=zopf");
  await expect(looks.getByRole("button", { name: "Blonder Zopf" })).toHaveAttribute("aria-pressed", "true");
  for (let tap = 0; tap < 4; tap++) await zoomIn.tap();
  await expect(stage).toHaveAttribute("data-zoom", "6.00");
  await stage.screenshot({ path: info.outputPath("galerie-mili-zopf.png") });
  for (let tap = 0; tap < 3; tap++) await zoomOut.tap();
  await looks.getByRole("button", { name: "Braun offen" }).tap();
  await expect(stage).toHaveAttribute("data-look", "haar=braun");
  await expect(page.locator(".figure-facts")).toContainText("Hazel Hair");
  await expect(page.locator(".figure-facts")).toContainText("Nur für Admins: in dieser Galerie und in der Figurenwahl der Spiele, auch in Unity");
  await expect(page.locator(".figure-clip")).toHaveCount(25);
  await expect(page.locator(".figure-clip:disabled")).toHaveCount(0);
  await page.getByRole("button", { name: /^Hängen/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "hang");
  await page.getByRole("button", { name: /^Hochziehen/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "climb");
  await page.getByRole("button", { name: /^Stehen/ }).tap();
  await page.getByRole("button", { name: /^Hintern zeigen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "taunt");
  await page.getByRole("button", { name: /^Handkuss/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "kiss");
  await expect(stage).toHaveAttribute("data-shot", "", { timeout: 10000 });
  await expect(stage).toHaveAttribute("data-loop", "idle");
  await page.getByRole("button", { name: /^Laufen/ }).tap();
  await expect(stage).toHaveAttribute("data-loop", "jog");
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("galerie-mili-codex.png") });
  expect(blocked).toEqual([]);
  await page.getByRole("button", { name: /^Schlagen/ }).tap();
  await expect(stage).toHaveAttribute("data-shot", "punch");
  await page.getByRole("button", { name: "Bolt" }).tap();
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
  await expect(page.getByRole("group", { name: "Figur wählen" }).getByRole("button")).toHaveCount(15);
  await expect(page.getByRole("button", { name: "TheGoldenSchmidt", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Entwürfe" }).getByRole("button")).toHaveText(["Wikinger Max (Claude)", "Wikinger Max (Q-Kopf)"]);
  await expect(page.getByRole("button", { name: "hot Mili (Claude)" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "hot Mili (Codex)" })).toHaveCount(0);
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
  await button("hot Mili (Claude)").tap();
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

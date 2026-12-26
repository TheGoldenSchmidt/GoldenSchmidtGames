import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { selectEntryCharacter } from "./select-entry-character";
import { selectLobbyGame } from "./select-lobby-game";

async function enterRoom(page: Page, name: string, code?: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(profile => localStorage.setItem("spielraum.profile.v1", JSON.stringify(profile)), { id: randomUUID(), username: name });
  await page.goto("/");
  await page.getByRole("button", { name: /Online spielen/ }).click();
  await page.getByRole("button", { name: code ? /^Raum beitreten/ : /^Raum erstellen/ }).click();
  await selectEntryCharacter(page, code ? "TheGoldenSchmidt" : "Wikinger Max");
  if (code) await page.getByRole("textbox", { name: "Raumcode" }).fill(code);
  await page.getByRole("button", { name: code ? "Raum beitreten" : "Neuen Raum erstellen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
}

async function placeOnWays(page: Page, team: "Bronze" | "Schiefer", wayNumbers: number[]) {
  const ranks = ["Ritter","Ritter","Ritter","Ritter","Ritter","Ritter","Ritter-Attrappe","Adliger Ritter","Adliger Ritter","Adliger Ritter","Edelritter-Attrappe","Bannerträger","Spion","Späher","Beschützer","Bogenschütze","Armbrustschütze"];
  for (const [i,name] of ranks.entries()) {
    await page.getByRole("button",{name:new RegExp("^"+name+", [0-9]+ verfügbar$")}).tap();
    const way = wayNumbers[Math.floor(i/5)], field = i%5+1;
    await page.getByRole("button",{name:team+", Weg "+way+", Feld "+field+", leer",exact:true}).tap();
  }
  await expect(page.getByText("17 / 17 Figuren")).toBeVisible();
}

const noOverflow = (page: Page) => page.evaluate(() => {
  const screen = document.querySelector(".wege-online")!;
  return document.documentElement.scrollWidth <= innerWidth && screen.scrollWidth <= screen.clientWidth;
});

/** The game scrolls inside its own fixed layer: grow the viewport for a picture of the whole screen. */
async function shot(page: Page, path: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => document.querySelector(".wege-online")!.scrollHeight);
  await page.setViewportSize({ width: size.width, height });
  await page.screenshot({ path });
  await page.setViewportSize(size);
}

test("Die Fünf Wege auf zwei Handys: verdeckt aufstellen, Taktikpause, gleichzeitig aufdecken", async ({ page, browser }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  const guest = await context.newPage();
  for (const device of [page, guest]) device.on("pageerror", error => errors.push(error.message));
  try {
    await enterRoom(page, "Anna");
    await selectLobbyGame(page, "fuenf-wege");
    await expect(page.getByRole("combobox", { name: "Serie" })).toHaveValue("1");
    await expect(page.getByRole("combobox", { name: "Spielerzahl" })).toHaveValue("2");
    const code = await page.locator(".room-code strong").innerText();
    await enterRoom(guest, "Ben", code);
    await expect(guest.getByRole("combobox", { name: "Serie" })).toBeDisabled();
    for (const device of [page, guest]) await device.getByRole("button", { name: "Ich bin bereit", exact: true }).click();

    // Both set up at the same time on their own phones; no intro, no handing over.
    for (const device of [page, guest]) await expect(device.getByText("Planungsphase")).toBeVisible();
    for (const device of [page,guest]) await device.getByRole("button",{name:"Voreingestelltes Set"}).click();
    await expect(guest.locator(".realm-names")).toContainText("Anna");
    await page.getByRole("button", { name: "Zufällig aufstellen", exact: true }).tap();
    await expect(page.getByText("17 / 17 Figuren")).toBeVisible();
    // Ben: Wege I bis III und Priorität 5 auf Weg I. Anna: Wege III bis V.
    await placeOnWays(guest, "Schiefer", [1, 2, 3, 4]);
    await guest.getByRole("combobox", { name: "Schiefer, Priorität für Weg I", exact: true }).selectOption("5");
    await expect(guest.getByRole("combobox", { name: "Schiefer, Priorität für Weg V", exact: true })).toHaveValue("1");
    expect(await noOverflow(guest)).toBe(true);
    await shot(guest, info.outputPath("aufstellung-320.png"));
    await guest.getByRole("button", { name: "Aufstellung bestätigen", exact: true }).tap();
    await expect(guest.getByText("Aufstellung verdeckt.")).toBeVisible();
    await expect(page.getByText("Ben hat die Aufstellung verdeckt.")).toBeVisible();

    // Anna clears the random army and places hers by hand.
    for (let i = 0; i < 25; i++) {
      const placed = page.locator(".army.bronze button.tile:has(img)").first();
      if (!(await placed.count())) break;
      await placed.tap();
    }
    await expect(page.getByText("0 / 17 Figuren")).toBeVisible();
    await placeOnWays(page, "Bronze", [3, 4, 5, 2]);
    await page.getByRole("button", { name: "Aufstellung bestätigen", exact: true }).tap();

    // Both phones play back the front fields way by way; Anna skips, Ben watches until the tactic pause.
    // Ben's spy stands in front on Weg III and uncovers Anna's rear fields there right away.
    for (const device of [page, guest]) await expect(device.getByText("Vordere Felder", { exact: true })).toBeVisible();
    await expect(guest.getByText("Schiefer deckt mit dem Spion Weg 3 hinten auf.")).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Aufdecken überspringen", exact: true }).tap();
    await expect(page.getByText("Taktikpause", { exact: true })).toBeVisible();
    await expect(guest.getByText("Taktikpause", { exact: true })).toBeVisible({ timeout: 10000 });
    await guest.getByRole("button", { name: "Gesamtkarte", exact: true }).tap();
    await expect(guest.getByRole("button", { name: "Bronze, Weg 3, Feld 1, Ritter, aufgedeckt" })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Bronze, Weg 3, Feld 4, Ritter, aufgedeckt" })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Bronze, Weg 4, Feld 4, verdeckt" })).toBeVisible();
    await expect(guest.getByLabel("Bronze, Priorität für Weg I 1", { exact: true })).toBeVisible();
    await expect(guest.getByRole("button",{name:"Bronze, Weg 4, Feld 2, Ritter, aufgedeckt",exact:true})).toBeVisible();
    await shot(page, info.outputPath("taktik.png"));

    // Private tactic moves: Anna moves an adliger Ritter, Ben swaps two priorities.
    await page.getByRole("button", { name: "Figur bewegen (2)", exact: true }).tap();
    await page.getByRole("button", { name: "Bronze, Weg 4, Feld 4, Adliger Ritter" }).tap();
    await page.getByRole("button", { name: "Bronze, Weg 1, Feld 4, leer" }).tap();
    await expect(page.getByRole("button", { name: "Figur bewegen (1)", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Bronze, Weg 1, Feld 4, Adliger Ritter" })).toBeVisible();
    await guest.getByRole("button", { name: "Prioritäten tauschen (1)", exact: true }).tap();
    await guest.getByRole("button", { name: "Schiefer, Priorität für Weg I", exact: true }).tap();
    await guest.getByRole("button", { name: "Schiefer, Priorität für Weg II", exact: true }).tap();
    await expect(guest.getByRole("button", { name: "Prioritäten tauschen (0)", exact: true })).toBeDisabled();
    await expect(guest.getByLabel("Schiefer, Priorität für Weg I 2", { exact: true })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Bronze, Weg 1, Feld 4, verdeckt" })).toBeVisible();
    await page.getByRole("button", { name: "Gesamtkarte", exact: true }).tap();
    await expect(page.getByLabel("Schiefer, Priorität für Weg I 5", { exact: true })).toBeVisible();

    // The back button asks before leaving, above the game screen.
    await page.getByRole("button", { name: "Zurück", exact: true }).tap();
    const leave = page.getByRole("dialog", { name: "Partie verlassen?" });
    await expect(leave).toBeVisible();
    // In the middle of the screen, not in its corner.
    const box = (await leave.boundingBox())!, screen = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - screen.width / 2)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - screen.height / 2)).toBeLessThan(2);
    await page.getByRole("button", { name: "Weiterspielen", exact: true }).tap();

    await page.getByRole("button", { name: "Taktikzug abschließen", exact: true }).tap();
    await expect(page.getByText("Taktikzug abgeschlossen.")).toBeVisible();
    await expect(guest.getByText("Anna hat den Taktikzug abgeschlossen.")).toBeVisible();
    await guest.getByRole("button", { name: "Taktikzug abschließen", exact: true }).tap();
    for (const device of [page, guest]) await expect(device.getByText("Hintere Felder", { exact: true })).toBeVisible();

    // Both clients report the same completed Best of 1.
    for (const device of [page, guest]) await expect(device.getByText("Auswertung", { exact: true })).toBeVisible({ timeout: 10000 });
    await expect(guest.getByRole("heading", { name: "Du gewinnst die Serie", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ben gewinnt die Serie", exact: true })).toBeVisible();
    await expect(page.getByLabel("Endstand in Siegespunkten")).toHaveText(/7\s*Bronze\s*:\s*12\s*Schiefer/);
    await expect(page.getByLabel("Schiefer, 5 Siegespunkte, Priorität 5")).toBeVisible();
    expect(await noOverflow(guest)).toBe(true);
    await shot(guest, info.outputPath("ergebnis-320.png"));
    await guest.getByText("Feldkarte ansehen",{exact:true}).click();
    await expect(guest.getByRole("button",{name:"Bronze, Weg 4, Feld 2, Ritter-Attrappe, aufgedeckt",exact:true})).toBeVisible();

    await page.getByRole("button", { name: "Zurück zur Lobby", exact: true }).tap();
    await expect(page.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "Mitspieler", exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("Beide Handys zeigen denselben gegenseitigen Bogentreffer",async({page,browser})=>{
  test.setTimeout(90000);
  const context=await browser.newContext({viewport:{width:360,height:740},isMobile:true,hasTouch:true});
  try {
    const guest=await context.newPage();
    await enterRoom(page,"Anna");await selectLobbyGame(page,"fuenf-wege");
    await enterRoom(guest,"Ben",await page.locator(".room-code strong").innerText());
    for(const device of [page,guest])await device.getByRole("button",{name:"Ich bin bereit",exact:true}).tap();
    for(const [device,team] of [[page,"Bronze"],[guest,"Schiefer"]] as const){
      await device.getByRole("button",{name:"Voreingestelltes Set"}).tap();
      await device.getByRole("button",{name:"Bogenschütze, 1 verfügbar",exact:true}).tap();
      await device.getByRole("button",{name:team+", Weg 1, Feld 4, leer",exact:true}).tap();
      for(let i=0;i<16;i++){
        const way=2+Math.floor(i/5),col=i%5+1;
        await device.getByRole("button",{name:team+", Weg "+way+", Feld "+col+", leer",exact:true}).tap();
      }
      await device.getByRole("button",{name:"Aufstellung bestätigen",exact:true}).tap();
    }
    for(const device of [page,guest]){
      await device.getByRole("button",{name:"Aufdecken überspringen",exact:true}).tap();
      await device.getByRole("button",{name:"Taktikzug abschließen",exact:true}).tap();
    }
    for(const device of [page,guest]){
      await expect(device.getByText("Auswertung",{exact:true})).toBeVisible({timeout:15000});
      await device.getByText("Feldkarte ansehen",{exact:true}).click();
      for(const team of ["Bronze","Schiefer"]){
        const casualty=device.getByRole("button",{name:team+", Weg 1, Feld 4, Bogenschütze, ausgeschaltet, aufgedeckt",exact:true});
        await expect(casualty.locator('[data-fallen="true"] .fallen-weapon')).toBeVisible();
        await expect(casualty.locator(".piece-points")).toHaveText("0");
      }
    }
  }finally{await context.close()}
});

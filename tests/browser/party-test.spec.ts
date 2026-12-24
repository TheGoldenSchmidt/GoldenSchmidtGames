import { selectEntryCharacter } from "./select-entry-character";
import { test, expect } from "@playwright/test";
import { botRoomMini, minigameMenu } from "./party-session";
import { moveKeys } from "./fight-moves";
import { CHARACTERS } from "../../shared/characters";
import { randomUUID } from "node:crypto";

test("Solo-Test: eigene JSON-Figur wählen, drehen und mit echten Bots spielen",async({page},info)=>{
  const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(profile=>localStorage.setItem("spielraum.profile.v1",JSON.stringify(profile)),{id:randomUUID(),username:"Anna"});
  await page.goto("/");await page.getByRole("button", {name: /Lokal spielen/}).click();
    await page.getByRole("button", {name: /^Inselparty 1–5 Bots/}).click();
    await expect(page.getByRole("button", {name: "Testpartie mit Bots erstellen"})).toBeDisabled();
    await expect(page.getByLabel("Deine Spielfigur").locator("option")).toHaveCount(CHARACTERS.length + 1);
    await page.getByLabel("Deine Spielfigur").selectOption({label: "Prime Rick"});
    await page.getByLabel("Bot-Mitspieler").selectOption("2");
  await page.getByRole("button",{name:"Testpartie mit Bots erstellen"}).click();
  await expect(page.getByText("Deine Testpartie",{exact:true})).toBeVisible();
  await page.locator(".room summary").filter({hasText:"Deine Spielfigur"}).click();
  const preview=page.getByRole("img",{name:/3D-Vorschau/});
  await expect(preview).toHaveAttribute("data-webgl","ready");
  for(const name of ["Morty Smith","Mr Nimbus","Pupa","Eric Cartman"]){
    await selectEntryCharacter(page,name);
    await expect(page.locator(".room summary").filter({hasText:"Deine Spielfigur"})).toContainText(name);
    await page.locator(".room summary").filter({hasText:"Deine Spielfigur"}).click();
    await expect(preview).toHaveAttribute("aria-label",`3D-Vorschau: ${name}`);
    await expect(preview).toHaveAttribute("data-webgl","ready");
  }
  await expect(preview).toHaveAttribute("data-character","alpha_eric_cartman");
  for(let i=0;i<4;i++)await page.getByRole("button",{name:"Figur drehen"}).click();
  await page.screenshot({path:info.outputPath("figurenwahl.png"),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator(".room summary").filter({hasText:"Deine Spielfigur"}).click();
  await page.getByRole("button",{name:"Ich bin bereit",exact:true}).click();
  const intro=page.getByRole("button",{name:"Intro überspringen"});if(await intro.count())await intro.click();
  await expect(page.locator(".party-mini-intro")).toBeVisible();
  await expect(page.getByText("Testpartie mit Bots",{exact:false}).first()).toBeVisible();
  await page.locator(".party-test-tools>summary").click();
  await page.getByLabel("Minispiel auswählen").selectOption("crates");
  await page.getByRole("button",{name:"Minispiel starten",exact:true}).click();
  await expect(page.locator(".party-test-tools")).not.toHaveAttribute("open","",{timeout:20000});
  await expect(page.getByRole("heading",{name:"Kistenkrawall",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Ich bin bereit",exact:true}).click();
  const arena=page.locator(".party-action-world");
  await expect(arena).toHaveAttribute("data-webgl","ready");
  await expect.poll(async()=>JSON.parse(await arena.getAttribute("data-actors")??"[]").some((a:{x:number;z:number})=>Math.abs(a.z-3.8)>.15),{timeout:10000}).toBe(true);
  await page.screenshot({path:info.outputPath("bots-in-arena.png"),fullPage:true});
  await page.locator(".party-test-tools>summary").click();await page.getByRole("button",{name:"Minispiel wiederholen"}).click();
  await expect(page.getByRole("heading",{name:"Kistenkrawall",exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test("Lokal spielen: Partymodi allein mit Bots, auch ohne Internet",async({page,context},info)=>{
  test.setTimeout(150000);
  const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(profile=>localStorage.setItem("spielraum.profile.v1",JSON.stringify(profile)),{id:randomUUID(),username:"Anna"});
  await page.goto("/");
  // The installed PWA serves everything from its cache once it has been loaded.
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller)),{timeout:30000}).toBe(true);
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await context.setOffline(true);
  await page.getByRole("button",{name:/Lokal spielen/}).click();
  await expect(page.getByRole("heading",{name:"Allein mit Bots"})).toBeVisible();
  for(const name of ["Roll It Up!","Inselparty","Freies Minispiel","Schlag den GoldenSchmidt","Super Schulterkampf"]){
    await page.getByRole("button",{name:new RegExp(`^${name.replace("!","\\!")} 1–5 Bots`)}).click();
    await expect(page.getByRole("heading",{name,exact:true})).toBeVisible();
    await expect(page.getByText("auch ohne Internet")).toBeVisible();
    await page.getByRole("button",{name:"Zurück"}).click();
  }
  await page.screenshot({path:info.outputPath("lokal-spielen.png"),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole("button",{name:/^Inselparty 1–5 Bots/}).click();
  await page.getByLabel("Deine Spielfigur").selectOption({label:"Prime Rick"});
  await page.getByLabel("Bot-Mitspieler").selectOption("1");
  await page.getByRole("button",{name:"Testpartie mit Bots erstellen"}).click();
  await expect(page.getByText("Deine Testpartie",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Ich bin bereit",exact:true}).click();
  const intro=page.getByRole("button",{name:"Intro überspringen"});if(await intro.count())await intro.click();
  // Opening minigame, then onto the board: all without a network connection.
  await page.locator(".party-mini-intro").getByRole("button",{name:"Ich bin bereit",exact:true}).click();
  const attempt=minigameMenu(page);
  await expect(attempt).toBeVisible();
  await expect(page.locator(".match-countdown, .party-action-countdown")).toHaveCount(0,{timeout:10000});
  await attempt.click();await page.getByRole("button",{name:/^(Jetzt aufgeben|Versuch beenden)$/}).click();
  const onward=page.getByRole("button",{name:"Ab auf die Insel",exact:true});
  await expect.poll(async()=>await onward.isVisible()||await page.locator("[data-board-phase]").count()>0,{timeout:70000}).toBe(true);
  if(await onward.isVisible())await onward.click();
  await expect(page.locator("[data-board-phase]")).toBeVisible({timeout:20000});
  await expect(page.getByRole("region",{name:"Inselkarte"})).toBeVisible();
  await page.screenshot({path:info.outputPath("inselparty-offline.png")});
  expect(errors).toEqual([]);
});


test("Golden Kombat läuft nach Offline-Neuladen mit neuer Belegung gegen einen Bot", async ({ page, context }, info) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30000 }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  await page.getByRole("button", { name: /^Golden Kombat 1 Bot/ }).tap();
  // Malik has no fixed skills: he chooses his faction.
  await page.getByLabel("Deine Spielfigur").selectOption("rig_malik");
  await page.getByRole("button", { name: "Testpartie mit Bots erstellen" }).tap();
  await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
  const intro = page.locator(".party-mini-intro");
  // The Unity build is loaded on demand. The web renderer is in the offline cache.
  await intro.getByRole("button", { name: "Web", exact: true }).tap();
  await expect(intro.getByRole("button", { name: "Web", exact: true })).toHaveAttribute("aria-pressed", "true", { timeout: 20000 });
  await intro.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
  const fight = page.locator(".match-game--goldenkombat");
  await expect(fight.locator(".match-standings li")).toHaveCount(2, { timeout: 15000 });
  await fight.getByRole("button", { name: "Schattenklan", exact: true }).tap();
  const jump = fight.getByRole("button", { name: "Sprung", exact: true });
  await expect(jump).toBeEnabled({ timeout: 15000 });
  await jump.tap();
  await fight.getByRole("button", { name: "Angriff", exact: true }).tap();
  await fight.getByRole("button", { name: "Kombos", exact: true }).tap();
  const list = fight.locator(".gk-moves");
  await expect(list).toContainText(/Dein Gegner steht (rechts|links) von dir/);
  expect(await moveKeys(list, "Schattenwirbel")).toBe("A · →A · A · A");
  expect(await moveKeys(list, "Nachtsichel")).toBe("↖A · A");
  expect(await moveKeys(list, "Schattenschlund")).toBe("←↓← + Spezial");
  await page.screenshot({ path: info.outputPath("kombat-offline.png") });
  expect(errors).toEqual([]);
});

test("Super Schulterkampf startet nach Offline-Neuladen mit Bots und animierten Figuren", async ({ page, context }, info) => {
  test.setTimeout(150000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = [], unity: string[] = [], sockets: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (new URL(r.url()).pathname.startsWith("/unity/")) unity.push(r.url()); });
  page.on("websocket", ws => sockets.push(ws.url()));
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30000 }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  await page.getByRole("button", { name: /Lokal spielen/ }).tap();
  const tile = page.getByRole("button", { name: /^Super Schulterkampf 1–5 Bots · Offline/ });
  await expect(tile).toBeInViewport();
  await page.screenshot({ path: info.outputPath("lokale-spiele.png") });
  await tile.tap();
  await page.getByLabel("Deine Spielfigur").selectOption("rig_sonnenschmied");
  await page.getByLabel("Bot-Mitspieler").selectOption("3");
  await page.getByRole("button", { name: "Kampf vorbereiten" }).tap();
  await expect(page.getByText("Dein Bot-Kampf", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
  const intro = page.locator(".party-mini-intro");
  await expect(intro.getByRole("button", { name: "Web", exact: true })).toHaveAttribute("aria-pressed", "true", { timeout: 20000 });
  await intro.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
  const fight = page.locator(".match-game--schulterkampfvoll");
  await expect(fight.locator(".match-standings li")).toHaveCount(4, { timeout: 15000 });
  await expect(fight.locator(".match-standings li").filter({ hasText: "Inselbot" })).toHaveCount(3);
  await expect(fight.locator(".match-world")).toHaveAttribute("data-fight-clip", /.+/, { timeout: 20000 });
  await expect(fight.locator(".match-countdown")).toHaveCount(0, { timeout: 15000 });
  await expect(fight.locator(".match-hud__info p")).toContainText("3 Leben");
  await fight.getByRole("button", { name: "Angriff", exact: true }).tap();
  await expect(fight.locator(".match-hud__info p")).toHaveText(/(?:[1-3] Leben · [1-9]\d* %|K\.o\.!)/, { timeout: 30000 });
  await page.screenshot({ path: info.outputPath("offline-kampf.png") });
  expect(unity).toEqual([]);
  expect(sockets).toEqual([]);
  expect(errors).toEqual([]);
});

test("Super Schulterkampf in der Inselparty mit Bot zeigt die Pool-Fassung und ihre Kombos", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "Nur Smartphone");
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await botRoomMini(page, "schulterkampf", true);
  await page.getByRole("button", { name: "Übungsrunde für alle starten", exact: true }).tap();
  const fight = page.locator(".match-game--schulterkampf");
  await expect(fight).toBeVisible();
  await expect(fight.locator(".match-hud p[role=status]")).toContainText("2 Leben", { timeout: 15000 });
  await minigameMenu(page).tap();
  await fight.getByRole("button", { name: "Kombos", exact: true }).tap();
  await expect(fight.getByRole("region", { name: "Kombos am Boden" })).toContainText("Kinnhaken");
  expect(errors).toEqual([]);
});

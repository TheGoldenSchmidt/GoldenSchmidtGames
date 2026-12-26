import { expect, test, type Page } from "@playwright/test";
import { matchStarted, onlineSession, request } from "./party-session";
import { routeTo, targetOf, type DoppelGame } from "../../shared/matches/doppelgaenger";
import type { MatchState } from "../../shared/matches/types";

/** Doppelgänger (nur Smartphone): Anna spielt über die Seite per Touch, Ben sendet normale Eingaben über seinen eigenen Zugang. */
type Session = Awaited<ReturnType<typeof onlineSession>>;
type View = MatchState<DoppelGame>;
/** What this person's own device gets from the room, so the test knows no more than a phone does. */
const viewOf = async (session: Session, i: number) => (await request(session.sockets[i], "qwixx:state")).partyGame!.mini!.match as View;
const own = (view: View, id: string) => { const me = view.game.people[id]; return { me, f: view.game.figures[me.figure] }; };

async function stick(page: Page) {
  const box = (await page.getByRole("group", { name: "Bewegungsstick" }).boundingBox())!, cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  let down = false;
  return {
    async point(angle: number) { if (!down) { await page.mouse.move(cx, cy); await page.mouse.down(); down = true; } await page.mouse.move(cx + Math.cos(angle) * 36, cy + Math.sin(angle) * 36); },
    async release() { if (down) await page.mouse.up(); down = false; }
  };
}
const towards = (f: { x: number; y: number }, to: { x: number; y: number }) => { const way = routeTo(f.x, f.y, to.x, to.y); return Math.atan2(way[1] - f.y, way[0] - f.x); };
const near = <T extends { x: number; y: number }>(f: { x: number; y: number }, list: T[]) => [...list].sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))[0];
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && [...document.querySelectorAll(".match-controls > *, .match-hud > *")].every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1; }));

for (const reducedMotion of ["no-preference", "reduce"] as const) test(`Doppelgänger: Anleitung, Laufen, Münze, Enttarnen, Auflösung und Ergebnis (${reducedMotion})`, async ({ page }, info) => {
  test.setTimeout(150000);
  await page.emulateMedia({ reducedMotion });
  await page.addInitScript(() => { const w = window as unknown as { buzz: number }; w.buzz = 0; Object.defineProperty(navigator, "vibrate", { value: () => { w.buzz++; return true; } }); });
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const session = await onlineSession(page, false, undefined, false, "free-minigame", { miniId: "doppelgaenger" });
  const [anna, ben] = session.ids; let seq = 0;
  const benSends = async (view: View, angle?: number, strike?: number) => {
    const p = view.players.find(q => q.id === ben)!;
    await session.control(ben, { x: angle === undefined ? 0 : Math.cos(angle), y: angle === undefined ? 0 : Math.sin(angle), ax: 0, ay: 0, ha: false, hb: false, ca: 0, cb: 0, cn: p.usedN + (strike === undefined ? 0 : 1), n: strike ?? 0 }, ++seq);
  };
  try {
    // Anleitung
    await expect(page.getByRole("heading", { name: "Doppelgänger", exact: true })).toBeVisible();
    await expect(page.getByText(/Sammle unauffällig Münzen/).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath("anleitung.png") });
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    await session.action({ type: "ready" }, ben);
    await expect(page.locator(".match-countdown")).toBeVisible();
    await page.screenshot({ path: info.outputPath("countdown.png") });
    await matchStarted(page);
    // Der Tipp auf „Ich bin bereit“ darf vibrieren, ab hier bleibt jedes Handy ruhig: Man sitzt nebeneinander.
    await page.evaluate(() => { (window as unknown as { buzz: number }).buzz = 0; });
    const chip = (name: string) => page.getByRole("list", { name: "Zwischenstand" }).getByRole("listitem").filter({ hasText: name }).locator("b");
    const thumb = await stick(page);

    // Laufen
    const before = own(await viewOf(session, 0), anna).f;
    await thumb.point(before.x < 8 ? 0 : Math.PI);
    await expect.poll(async () => { const { f } = own(await viewOf(session, 0), anna); return Math.hypot(f.x - before.x, f.y - before.y); }).toBeGreaterThan(1);

    // Münze: über den Stick zur nächsten laufen; Ben schlägt unterdessen einen Statisten, sein Punktestand bleibt bei Anna stehen.
    let struck = false;
    await expect.poll(async () => {
      const view = await viewOf(session, 0), { me, f } = own(view, anna);
      if (view.game.phase !== "play") throw new Error("Runde zu früh vorbei");
      await thumb.point(towards(f, near(f, view.game.coins)));
      const his = await viewOf(session, 1), b = own(his, ben), mark = targetOf(his.game.figures, b.me.figure);
      if (!struck && mark >= 0 && mark !== me.figure) { await benSends(his, undefined, mark); struck = own(await viewOf(session, 1), ben).me.misses > 0 || struck; }
      else if (!struck) await benSends(his, towards(b.f, near(b.f, his.game.figures.filter((o, i) => i !== b.me.figure && i !== me.figure && !o.state))));
      return me.coins >= 1 && struck;
    }, { timeout: 45000, intervals: [60] }).toBe(true);
    await thumb.release();
    const mid = await viewOf(session, 0);
    expect(Object.keys(mid.game.people)).toEqual([anna]); expect(mid.game.totals[ben]).toBe(0);
    await expect(chip("Ben")).toHaveText("0");
    await expect.poll(async () => Number(await chip("Anna").textContent())).toBeGreaterThan(0);
    await expect(page.locator(".doppel-purse b")).toContainText(/Münze/);
    await page.screenshot({ path: info.outputPath("spiel.png") });

    // 320 Pixel: Feld, Stick und Taste ohne Überlauf.
    await page.setViewportSize({ width: 320, height: 568 }); await page.waitForTimeout(200);
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: info.outputPath("spiel-320.png") });
    await page.setViewportSize({ width: 390, height: 844 });

    // Enttarnen: Anna geht auf Ben zu, bis ihr Handy ihn markiert, dann ein Tipp.
    const button = page.getByRole("button", { name: "Enttarnen", exact: true });
    await expect.poll(async () => {
      const [view, his] = [await viewOf(session, 0), await viewOf(session, 1)];
      if (view.game.phase === "reveal") return true;
      const a = own(view, anna), b = own(his, ben), mark = targetOf(view.game.figures, a.me.figure);
      if (mark === b.me.figure) { await button.dispatchEvent("click"); await page.waitForTimeout(120); return (await viewOf(session, 0)).game.phase === "reveal"; }
      await thumb.point(towards(a.f, b.f)); await benSends(his);
      return false;
    }, { timeout: 60000, intervals: [60] }).toBe(true);
    await thumb.release();

    // Auflösung: Namen, Punkte und erst jetzt der fremde Zwischenstand.
    const table = page.getByRole("table", { name: /Auflösung Runde 1 von 3/ });
    await expect(table.getByRole("row", { name: /Ben.*enttarnt/ })).toContainText("−2");
    await expect(table.getByRole("row", { name: /Anna/ })).toContainText("+5");
    await expect(chip("Ben")).toHaveText(/-2|-1|\d/); await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath("aufloesung.png") });
    await page.setViewportSize({ width: 320, height: 568 }); await page.waitForTimeout(200);
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: info.outputPath("aufloesung-320.png") });
    await page.setViewportSize({ width: 390, height: 844 });

    // Neue Runde, neue Figur; Ben gibt auf, das Ergebnis erscheint.
    await expect(page.locator(".match-hud__info p")).toContainText("Runde 2/3", { timeout: 10000 });
    expect(await page.evaluate(() => (window as unknown as { buzz: number }).buzz), "kein Handy vibriert").toBe(0);
    await session.action({ type: "finish" }, ben);
    await expect(page.getByRole("heading", { name: "Euer Ergebnis", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("ergebnis.png") });
    expect(errors).toEqual([]);
  } finally { session.close(); }
});

test("Doppelgänger zu sechst auf 320 × 568: Spiel und Auflösung ohne Überlauf, Verlassene stehen dabei", async ({ page }, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 320, height: 568 });
  const session = await onlineSession(page, false, ["rig_max", "rig_sonnenschmied", "rig_max", "rig_sonnenschmied", "rig_max", "rig_sonnenschmied"], false, "free-minigame", { miniId: "doppelgaenger" });
  const [anna, ben, ...others] = session.ids; let seq = 0;
  try {
    await page.getByRole("button", { name: "Ich bin bereit", exact: true }).tap();
    for (const id of [ben, ...others]) await session.action({ type: "ready" }, id);
    await matchStarted(page);
    await expect(page.locator(".match-standings li")).toHaveCount(6);
    expect(await fits(page)).toBe(true);
    // Das Feld behält Platz: Der Zwischenstand nimmt höchstens ein gutes Fünftel der Höhe.
    expect((await page.locator(".match-hud__info").boundingBox())!.height).toBeLessThan(130);
    await page.screenshot({ path: info.outputPath("spiel-zu-sechst.png") });
    for (const id of others) await session.action({ type: "finish" }, id);
    // Ben geht auf Anna zu und enttarnt sie; danach ist nur noch eine Person unerkannt.
    await expect.poll(async () => {
      const [view, his] = [await viewOf(session, 0), await viewOf(session, 1)];
      if (view.game.phase === "reveal") return true;
      const a = own(view, anna), b = own(his, ben), hit = targetOf(his.game.figures, b.me.figure) === a.me.figure, angle = towards(b.f, a.f), p = his.players.find(q => q.id === ben)!;
      await session.control(ben, { x: hit ? 0 : Math.cos(angle), y: hit ? 0 : Math.sin(angle), ax: 0, ay: 0, ha: false, hb: false, ca: 0, cb: 0, cn: p.usedN + (hit ? 1 : 0), n: hit ? a.me.figure : 0 }, ++seq);
      return false;
    }, { timeout: 60000, intervals: [60] }).toBe(true);
    const table = page.getByRole("table", { name: /Auflösung Runde 1 von 3/ });
    await expect(table.getByRole("row")).toHaveCount(7);
    await expect(table.getByRole("row", { name: /Anna.*enttarnt/ })).toBeVisible();
    await expect(table.getByRole("row", { name: /gegangen/ })).toHaveCount(4);
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath("aufloesung-zu-sechst.png") });
    expect(await fits(page)).toBe(true);
  } finally { session.close(); }
});

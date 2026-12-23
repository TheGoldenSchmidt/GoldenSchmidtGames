import type { Page } from "@playwright/test";

/** Records every own move of the fight training from now on (`data-act` changes too quickly for polling). */
export async function recordActs(page: Page) {
  await page.evaluate(() => {
    const seen = (window as unknown as { gsgActs: string[] }).gsgActs = [];
    const stage = document.querySelector(".fight-training-stage")!;
    new MutationObserver(() => { const act = stage.getAttribute("data-act"); if (act) (seen as string[]).push(act); }).observe(stage, { attributes: true, attributeFilter: ["data-act"] });
  });
  return {
    acts: () => page.evaluate(() => [...(window as unknown as { gsgActs: string[] }).gsgActs]),
    clear: () => page.evaluate(() => { (window as unknown as { gsgActs: string[] }).gsgActs.length = 0; })
  };
}

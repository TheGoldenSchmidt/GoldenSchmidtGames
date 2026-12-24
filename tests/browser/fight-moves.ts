import type { Locator } from "@playwright/test";

const LABELS: Record<string, string> = { rechts: "→", links: "←", runter: "↓", hoch: "↑", "hoch rechts": "↗", "hoch links": "↖", "runter rechts": "↘", "runter links": "↙" };
const MIRROR: Record<string, string> = { "→": "←", "←": "→", "↗": "↖", "↖": "↗", "↘": "↙", "↙": "↘" };

/** Keys of drawn arrows and text as one line: the arrows as signs, as they stand on the screen. */
export const drawnKeys = async (keys: Locator) => (await keys.evaluate(node => [...node.childNodes].flatMap(n => n instanceof SVGElement ? [`<${n.getAttribute("aria-label")}>`] : [n.textContent ?? ""]).join("")))
  .replace(/<([^>]+)>/g, (_, label: string) => LABELS[label] ?? `<${label}>`);

/** Which side the combo list says the opponent stands on. */
export const opponentSide = async (list: Locator) => /steht (rechts|links) von dir/.exec(await list.locator("p").first().textContent() ?? "")?.[1];

/** Keys of a move in Golden Kombat's combo list as for an opponent on the right: → towards them. */
export async function moveKeys(list: Locator, name: string) {
  const keys = await drawnKeys(list.locator("li").filter({ has: list.page().getByText(name, { exact: true }) }).locator("kbd").first());
  return await opponentSide(list) === "links" ? [...keys].map(c => MIRROR[c] ?? c).join("") : keys;
}

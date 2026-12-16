import { FIGHT_LAYOUT } from "../../src/matches/fightControls";

export type FightKeySlot = "main" | "left" | "diag" | "up" | "edge-up" | "edge-left";

/**
 * Centre of a control of the fight HUD at size "Mittel" in a landscape frame (CSS px, default 844 × 390).
 * Unity converts FIGHT_LAYOUT from CSS px into its panel units, so the places are those of the web view.
 * `dpad-up` and `dpad-right` are arms of the direction keys at the left edge.
 */
export function unityFightKey(slot: FightKeySlot | "dpad" | "dpad-up" | "dpad-right", width = 844, height = 390): [number, number] {
  const L = FIGHT_LAYOUT;
  if (slot.startsWith("dpad")) {
    const c = L.edge + L.dpad / 2, arm = L.dpad / 3;
    const [dx, dy] = slot === "dpad-up" ? [0, -arm] : slot === "dpad-right" ? [arm, 0] : [0, 0];
    return [c + dx, height - c + dy];
  }
  const c = L.edge + L.main / 2, d = L.radius * Math.SQRT1_2, out = L.radius + L.ring / 2 + L.gap + L.extra / 2;
  const [dx, dy] = { main: [0, 0], left: [L.radius, 0], diag: [d, d], up: [0, L.radius], "edge-up": [0, out], "edge-left": [out, 0] }[slot as FightKeySlot];
  return [width - c - dx, height - c - dy];
}

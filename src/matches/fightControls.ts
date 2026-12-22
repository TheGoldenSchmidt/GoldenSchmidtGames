import { useEffect, useState } from "react";

/**
 * Touch controls of both fighting games (Super Schulterkampf, Golden Kombat), the same in the web view
 * and in Unity: a floating joystick or fixed direction keys on one side, the thumb arc opposite.
 * The choice is stored per phone (it depends on hands and screen, not on the account) and reaches
 * Unity with the match setup, a live message and the address of the Unity test games.
 */
export type FightPad = "stick" | "dpad";
export type FightSize = "s" | "m" | "l";
export const FIGHT_OPACITIES = [80, 90, 100] as const;
export interface FightControls {
  pad: FightPad; size: FightSize;
  moveSide: "left" | "right";
  opacity: typeof FIGHT_OPACITIES[number];
}

export const FIGHT_PAD_NAMES: Record<FightPad, string> = { stick: "Joystick", dpad: "Richtungstasten" };
export const FIGHT_SIZE_NAMES: Record<FightSize, string> = { s: "Klein", m: "Mittel", l: "Groß" };
export const DEFAULT_FIGHT_CONTROLS: FightControls = { pad: "stick", size: "m", moveSide: "left", opacity: 100 };

const KEY = "gsg.fight.controls";
const EVENT = "gsg:fight-controls";

const isPad = (value: unknown): value is FightPad => value === "stick" || value === "dpad";
const isSize = (value: unknown): value is FightSize => value === "s" || value === "m" || value === "l";

const LEGACY_KEY = "gsg.kombat.legacy";

export function legacyKombat() {
  try { return localStorage.getItem(LEGACY_KEY) === "1"; } catch { return false; }
}

export function saveLegacyKombat(on: boolean) {
  try { localStorage.setItem(LEGACY_KEY, on ? "1" : "0"); } catch { /* storage disabled */ }
}

// Only a new match on an authority that supports both layouts opts in.
export function usesKombatV2(view: { id: string; game: unknown }) {
  return view.id === "goldenkombat" && (view.game as { controlsVersion?: number } | null)?.controlsVersion === 2 && !legacyKombat();
}

export function loadFightControls(): FightControls {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<FightControls> | null;
    // Read each option independently: K05 saves contain just pad and size.
    return {
      pad: isPad(saved?.pad) ? saved.pad : DEFAULT_FIGHT_CONTROLS.pad,
      size: isSize(saved?.size) ? saved.size : DEFAULT_FIGHT_CONTROLS.size,
      moveSide: saved?.moveSide === "right" ? "right" : "left",
      opacity: FIGHT_OPACITIES.find(value => value === saved?.opacity) ?? DEFAULT_FIGHT_CONTROLS.opacity
    };
  } catch { return { ...DEFAULT_FIGHT_CONTROLS }; }
}

export function saveFightControls(next: FightControls) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: this page only */ }
  window.dispatchEvent(new CustomEvent<FightControls>(EVENT, { detail: next }));
}

/** The current choice; follows changes made elsewhere on the page (settings, match menu). */
export function useFightControls() {
  const [controls, setControls] = useState(loadFightControls);
  useEffect(() => {
    const changed = (event: Event) => setControls((event as CustomEvent<FightControls>).detail);
    window.addEventListener(EVENT, changed);
    return () => window.removeEventListener(EVENT, changed);
  }, []);
  return controls;
}
export const onFightControls = (listener: (controls: FightControls) => void) => {
  const changed = (event: Event) => listener((event as CustomEvent<FightControls>).detail);
  window.addEventListener(EVENT, changed);
  return () => window.removeEventListener(EVENT, changed);
};

/**
 * Sizes in CSS px at "Mittel" (Unity uses the same numbers in panel units, `Hud.FightLayout`). The arc
 * centres lie around the main button in the corner: three on a quarter circle (left, diagonal, above),
 * the context keys further out on the bottom and right edge. Every key stays at least 44 px.
 */
export const FIGHT_LAYOUT = {
  edge: 10, main: 66, ring: 50, radius: 78, extra: 44, gap: 10,
  stick: 88, knob: 38, deadzone: .18, dpad: 132,
  scale: { s: .85, m: 1, l: 1.2 } as Record<FightSize, number>
} as const;

/** Direction keys: the finger's position around the cross's centre, in eight sectors (diagonals by sliding). */
export function dpadVector(dx: number, dy: number, half: number): { x: number; y: number } {
  if (Math.hypot(dx, dy) < half * .22) return { x: 0, y: 0 };
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const angle = sector * Math.PI / 4, x = Math.round(Math.cos(angle) * 1000) / 1000, y = Math.round(Math.sin(angle) * 1000) / 1000;
  return { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y };
}

/**
 * Joystick: within the dead zone the stick reads neutral (a resting thumb does not walk); beyond it the
 * travel goes unchanged to the rules, which read their own direction thresholds (combat/input.ts).
 */
export function stickVector(dx: number, dy: number, radius: number, deadzone: number = FIGHT_LAYOUT.deadzone) {
  const length = Math.hypot(dx, dy) / radius;
  if (length < deadzone) return { x: 0, y: 0 };
  const k = 1 / Math.max(1, length);
  return { x: dx / radius * k, y: dy / radius * k };
}
/** Radius of the ring drawn inside the joystick: within it attacks are neutral (profile „Plattform“, 0.35). */
export const NEUTRAL_RING = .35;

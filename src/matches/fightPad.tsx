import type { ReactNode } from "react";
import { DirectionPad, FloatStick } from "./controls";
import { dpadVector, FIGHT_PAD_NAMES, FIGHT_SIZE_NAMES, NEUTRAL_RING, saveFightControls, stickVector, useFightControls, type FightPad, type FightSize } from "./fightControls";

/**
 * Frame of the fighting games' touch controls: joystick or direction keys at the left edge (the
 * player's choice), the thumb arc in the lower right corner. Buttons take a slot class:
 * `fight-slot--main` (corner), `--left`, `--diag`, `--up` (quarter circle around it), `--edge-up`
 * and `--edge-left` (context keys on the right and bottom edge).
 */
export function FightControlsFrame({ onMove, disabled, children, aside }: { onMove: (x: number, y: number) => void; disabled?: boolean; children: ReactNode; aside?: ReactNode }) {
  const controls = useFightControls();
  return <div className={`fight-controls fight-controls--${controls.size}`} data-pad={controls.pad}>
    {controls.pad === "dpad"
      ? <DirectionPad disabled={disabled} onMove={onMove} toVector={dpadVector} />
      : <FloatStick disabled={disabled} onMove={onMove} toVector={stickVector} neutral={NEUTRAL_RING} />}
    {aside}
    <div className="fight-arc" role="group" aria-label="Kampftasten">{children}</div>
  </div>;
}

/** The choice of controls, in the account dialog and in the fighting games' menu; stored on this phone at once. */
export function FightControlSettings({ compact = false }: { compact?: boolean }) {
  const controls = useFightControls();
  const pick = <K extends "pad" | "size">(key: K, value: K extends "pad" ? FightPad : FightSize) => saveFightControls({ ...controls, [key]: value });
  // In the HUD menu the menu's own buttons (unpicked ones quiet), in the account dialog light chips.
  const look = (picked: boolean) => compact ? (picked ? "" : "is-quiet") : "iw-chip iw-chip--light";
  return <div className={`fight-settings ${compact ? "fight-settings--compact" : ""}`}>
    <div className="fight-settings__row" role="group" aria-label="Bewegung in Kampfspielen">
      <span>Bewegung</span>
      {(["stick", "dpad"] as const).map(pad => <button type="button" key={pad} className={look(controls.pad === pad)} aria-pressed={controls.pad === pad} onClick={() => pick("pad", pad)}>{FIGHT_PAD_NAMES[pad]}</button>)}
    </div>
    <div className="fight-settings__row" role="group" aria-label="Tastengröße in Kampfspielen">
      <span>Tastengröße</span>
      {(["s", "m", "l"] as const).map(size => <button type="button" key={size} className={look(controls.size === size)} aria-pressed={controls.size === size} onClick={() => pick("size", size)}>{FIGHT_SIZE_NAMES[size]}</button>)}
    </div>
  </div>;
}

import type { CSSProperties, ReactNode } from "react";
import { DirectionPad, FloatStick } from "./controls";
import { dpadVector, FIGHT_OPACITIES, FIGHT_PAD_NAMES, FIGHT_SIZE_NAMES, NEUTRAL_RING, saveFightControls, stickVector, useFightControls, type FightControls } from "./fightControls";

/**
 * Frame of the fighting games' touch controls: movement on the chosen side, actions opposite.
 * Only the positions change, never the direction of input, icons or text. Buttons take a slot class:
 * `fight-slot--main` (corner), `--left`, `--diag`, `--up` (quarter circle around it), `--edge-up`
 * and `--edge-left` (context keys along the side and bottom edges).
 */
export function FightControlsFrame({ onMove, disabled, children, aside }: { onMove: (x: number, y: number) => void; disabled?: boolean; children: ReactNode; aside?: ReactNode }) {
  const controls = useFightControls();
  // A fresh subtree also drops pointer capture on the old layout.
  const key = [controls.pad, controls.size, controls.moveSide, controls.opacity].join("-");
  return <div key={key} className={`fight-controls fight-controls--${controls.size}`} data-pad={controls.pad}
    data-move-side={controls.moveSide} style={{ "--fight-opacity": controls.opacity / 100 } as CSSProperties}>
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
  const pick = <K extends keyof FightControls>(key: K, value: FightControls[K]) => saveFightControls({ ...controls, [key]: value });
  // In the HUD menu the menu's own buttons (unpicked ones quiet), in the account dialog light chips.
  const look = (picked: boolean) => compact ? (picked ? "" : "is-quiet") : "iw-chip iw-chip--light";
  return <div className={`fight-settings ${compact ? "fight-settings--compact" : ""}`}>
    <div className="fight-settings__row" role="group" aria-label="Bewegung in Kampfspielen">
      <span>Bewegung</span>
      {(["stick", "dpad"] as const).map(pad => <button type="button" key={pad} className={look(controls.pad === pad)} aria-pressed={controls.pad === pad} onClick={() => pick("pad", pad)}>{FIGHT_PAD_NAMES[pad]}</button>)}
    </div>
    <div className="fight-settings__row" role="group" aria-label="Seite für die Bewegung">
      <span>Seite für die Bewegung</span>
      {(["left", "right"] as const).map(side => <button type="button" key={side} className={look(controls.moveSide === side)}
        aria-pressed={controls.moveSide === side} onClick={() => pick("moveSide", side)}>{side === "left" ? "Links" : "Rechts"}</button>)}
    </div>
    <div className="fight-settings__row" role="group" aria-label="Tastengröße in Kampfspielen">
      <span>Tastengröße</span>
      {(["s", "m", "l"] as const).map(size => <button type="button" key={size} className={look(controls.size === size)} aria-pressed={controls.size === size} onClick={() => pick("size", size)}>{FIGHT_SIZE_NAMES[size]}</button>)}
    </div>
    <div className="fight-settings__row" role="group" aria-label="Deckkraft der Steuerung">
      <span>Deckkraft</span>
      {FIGHT_OPACITIES.map(value => <button type="button" key={value} className={look(controls.opacity === value)}
        aria-pressed={controls.opacity === value} onClick={() => pick("opacity", value)}>{`${value} %`}</button>)}
    </div>
  </div>;
}

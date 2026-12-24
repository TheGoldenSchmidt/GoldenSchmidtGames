import { FIGHT_LAYOUT, useFightControls } from "./fightControls";
import type { TapeEntry } from "./inputTape";
import { KeyArrow } from "./KeyArrow";

/** The buttons in the colours of their keys on the screen; every one is named as well. */
const TONES: Record<string, string> = { A: "gold", Schlag: "gold", Spezial: "cyan", Sprung: "cyan" };

/**
 * Input display of the fight training: a strip between movement and buttons, newest at the right, with
 * the direction the rules read right now at its end. Touches pass through.
 */
export function InputTapeView({ entries, live }: { entries: readonly TapeEntry[]; live: string }) {
  const { size, pad, moveSide } = useFightControls(), k = FIGHT_LAYOUT.scale[size];
  // Room of the movement pad and of the thumb arc up to its outermost key, as in matches.css.
  const move = Math.round((pad === "dpad" ? FIGHT_LAYOUT.dpad : FIGHT_LAYOUT.stick) * k) + 10;
  const arc = Math.round((FIGHT_LAYOUT.main / 2 + FIGHT_LAYOUT.radius) * k + Math.max(44, FIGHT_LAYOUT.ring * k) / 2 + FIGHT_LAYOUT.gap * k + FIGHT_LAYOUT.extra) + 10;
  const [left, right] = moveSide === "left" ? [move, arc] : [arc, move];
  return <div className="input-tape" style={{ left: `calc(var(--fp-l) + ${left}px)`, right: `calc(var(--fp-r) + ${right}px)` }}>
    <ol aria-label="Letzte Eingaben">{entries.map(e => <li key={e.id} className={`is-${e.state}${e.linked ? " is-linked" : ""}`}>
      <span className="input-tape__keys">
        {[...e.arrows].map((arrow, i) => <KeyArrow key={i} arrow={arrow} />)}
        {e.block && <kbd>Block</kbd>}
        {e.key && <kbd className={TONES[e.key] && `is-${TONES[e.key]}`}>{e.key}</kbd>}
      </span>
      <span className="input-tape__move">{e.text || "…"}</span>
    </li>)}</ol>
    <span className="input-tape__live">{live ? <KeyArrow arrow={live} /> : <i aria-label="keine Richtung" role="img" />}</span>
  </div>;
}

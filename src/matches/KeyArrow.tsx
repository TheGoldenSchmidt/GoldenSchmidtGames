/** Direction arrows of the fighting games, drawn: some mobile fonts lack the diagonals. */
const ARROWS: Record<string, [angle: number, label: string]> = {
  "→": [0, "rechts"], "←": [180, "links"], "↓": [90, "runter"], "↑": [-90, "hoch"],
  "↗": [-45, "hoch rechts"], "↖": [-135, "hoch links"], "↘": [45, "runter rechts"], "↙": [135, "runter links"]
};
const MIRRORED: Record<string, string> = { "→": "←", "←": "→", "↗": "↖", "↖": "↗", "↘": "↙", "↙": "↘" };
export const isArrow = (part: string) => part in ARROWS;

/** `face` −1 turns an arrow of the move lists (written for a fighter facing right) to the screen direction. */
export function KeyArrow({ arrow, face = 1 }: { arrow: string; face?: 1 | -1 }) {
  const [angle, label] = ARROWS[face === 1 ? arrow : MIRRORED[arrow] ?? arrow];
  return <svg className="key-arrow" role="img" aria-label={label} width="1.15em" height="1.15em" viewBox="0 0 16 16">
    <path d="M1.5 8h13M9 2.5 14.5 8 9 13.5" transform={`rotate(${angle} 8 8)`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
  </svg>;
}

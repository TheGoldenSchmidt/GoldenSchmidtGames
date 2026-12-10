import { jumpTargets, type Army } from "../../../../shared/fuenfWege";
import { numerals } from "./Feldkarte";

export function Sprungwahl({army, value, change}: {army: Army; value: number | null; change: (to: number | null) => void}) {
  if (!army.cells.includes("springer")) return null;
  const targets = jumpTargets(army);
  return <label>Springer vor dem Clash
    <select value={value !== null && targets.includes(value) ? value : ""} onChange={e => change(e.target.value === "" ? null : Number(e.target.value))}>
      <option value="">Stehen bleiben</option>
      {targets.map(i => <option key={i} value={i}>Weg {numerals[Math.floor(i/5)]} · Feld {i%5+1} ({i%5<3 ? "vorne" : "hinten"})</option>)}
    </select>
  </label>;
}

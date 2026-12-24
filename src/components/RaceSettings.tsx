import { RACE_COUNTS, RACE_DEFAULTS, RACE_POOLS, type RaceOptions } from "../../shared/race";
import { RACE_SIZES, RACE_TRACKS, type RaceKind } from "../../shared/raceTracks";

export const RACE_SIZE_NAMES = { alle: "Alle Längen", kurz: "Kurz", mittel: "Mittel", lang: "Lang" } as const;
const POOL_NAMES = { gemischt: "Gemischt", fest: "Feste Strecken", zufall: "Zufallsstrecken" } as const;

/** Lobby-Einstellungen der Online-Rennen: Rennen oder Grand Prix, Strecken, Länge, Bots. */
export function RaceSettings({ kind, value = RACE_DEFAULTS, disabled, onChange }: { kind: RaceKind; value?: RaceOptions; disabled: boolean; onChange: (value: Partial<RaceOptions>) => void }) {
  const fixed = RACE_TRACKS[kind].filter(track => value.size === "alle" || track.size === value.size).length;
  return <>
    <label>
      <span>Rennen</span>
      <select value={value.races} disabled={disabled} onChange={event => onChange({ races: Number(event.target.value) as RaceOptions["races"] })}>
        {RACE_COUNTS.map(races => <option key={races} value={races}>{races === 1 ? "Einzelnes Rennen" : `Grand Prix · ${races} Rennen`}</option>)}
      </select>
    </label>
    <label>
      <span>Länge</span>
      <select value={value.size} disabled={disabled} onChange={event => onChange({ size: event.target.value as RaceOptions["size"] })}>
        {(["alle", ...RACE_SIZES] as const).map(size => <option key={size} value={size}>{RACE_SIZE_NAMES[size]}</option>)}
      </select>
    </label>
    <label>
      <span>Strecken</span>
      <select value={value.pool} disabled={disabled} onChange={event => onChange({ pool: event.target.value as RaceOptions["pool"] })}>
        {RACE_POOLS.map(pool => <option key={pool} value={pool}>{POOL_NAMES[pool]}</option>)}
      </select>
    </label>
    {kind === "kart" && <label>
      <span>Bots</span>
      <select value={value.bots ? "ja" : "nein"} disabled={disabled} onChange={event => onChange({ bots: event.target.value === "ja" })}>
        <option value="ja">Feld auf sechs auffüllen</option>
        <option value="nein">Nur wir</option>
      </select>
    </label>}
    {value.pool === "fest" && fixed < value.races && <p className="iw-note race-settings__note">In dieser Länge gibt es {fixed === 1 ? "nur eine feste Strecke" : `nur ${fixed} feste Strecken`}. Den Rest füllen Zufallsstrecken auf.</p>}
  </>;
}

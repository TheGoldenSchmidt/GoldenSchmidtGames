import { isWorkshopMini, miniEligible, miniName, miniPlayerHint, miniPool, READY_MINI_IDS, WORKSHOP_LABEL, WORKSHOP_MINI_IDS, type PlayableMiniId } from "../../shared/minigameCatalog";
import { isTileMode, MINIGAME_DEFAULTS, type MinigameMode, type MinigameOptions } from "../../shared/minigameModes";

export function MinigameSettings({ mode, value = MINIGAME_DEFAULTS, players, disabled, onChange }: {
  mode: MinigameMode; value?: MinigameOptions; players: number; disabled: boolean; onChange: (value: MinigameOptions) => void;
}) {
  const options = { ...MINIGAME_DEFAULTS, ...value };
  // Super Schulterkampf and Golden Kombat play one fixed fight: nothing to set.
  if (isTileMode(mode)) return null;
  const option = (id: PlayableMiniId) => <option key={id} value={id} disabled={!miniEligible(id, players)}>{miniName(id)}{miniEligible(id, players) ? "" : ` (${miniPlayerHint(id)})`}</option>;
  return <fieldset className="settings-fields" aria-label="Minispieloptionen" disabled={disabled}>
    {mode === "free-minigame" ? <label><span>Minispiel</span><select value={options.miniId} onChange={e => onChange({ ...options, miniId: e.target.value as PlayableMiniId })}>
      {/* Unfinished minigames stay in their own area; whoever came from there can switch between them here. */}
      {isWorkshopMini(options.miniId)
        ? <optgroup label={WORKSHOP_LABEL}>{WORKSHOP_MINI_IDS.map(option)}</optgroup>
        : READY_MINI_IDS.map(option)}
    </select></label>
    : <label><span>Anzahl Minispiele</span><select value={options.rounds} onChange={e => onChange({ ...options, rounds: Number(e.target.value) })}>
      {miniPool(players).map((_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
    </select></label>}
  </fieldset>;
}

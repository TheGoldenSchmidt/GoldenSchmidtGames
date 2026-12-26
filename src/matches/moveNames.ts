/**
 * Names of the moves of both fighting games as the player reads them: status line and input display of
 * the fight training. What the rules' own lists name (combos, specials, steps) comes from there.
 */
import { ACT, FACTIONS, MOVE_LIST, MOVES as KOMBAT_MOVES, STEP_LIST, type Act as KombatAct, type Slot } from "../../shared/matches/goldenKombat";
export { MOVE_NAMES as FIGHT_MOVE_NAMES } from "../../shared/matches/schulterkampf";

/** Order of the specials and of what a full meter starts in `MOVE_LIST`. */
const SPECIALS: readonly Slot[] = ["Shot", "Fwd", "Back", "Down", "Up", "Air", "AirDown"], ULTIS: readonly Slot[] = ["Super"];
const PLAIN: Partial<Record<Slot, string>> = {
  S1: "Schlag", T1: "Tritt", FS: "Vorwärtsschlag", FT: "Vorwärtstritt", BS: "Rückwärtsschlag", BT: "Rückwärtstritt", JS: "Luftschlag", JT: "Lufttritt", Throw: "Wurf"
};
function kombatNames() {
  const names: Partial<Record<KombatAct, string>> = {
    gS2: "Zweiter Schlag", gT2: "Zweiter Tritt", sS2: "Zweiter Schlag", sK2: "Zweiter Tritt", sS4: "Dritter Schlag",
    fS2: "Zweiter Schlag", fK2: "Zweiter Tritt", fH3: "Dritter Schlag", gFS: "Überkopfschlag", breaker: "Ausbruch"
  };
  for (const f of FACTIONS) {
    const { strings, specials, ultis } = MOVE_LIST[f], slots = ACT[f];
    const put = (slot: Slot, name: string | undefined) => { if (name) names[slots[slot]] ??= name; };
    SPECIALS.forEach((slot, i) => put(slot, specials[i]?.name));
    ULTIS.forEach((slot, i) => put(slot, ultis[i]?.name));
    // The list ends with the two moves for a crouching attack.
    put("DS", strings[3].name); put("DT", strings[4].name);
    put("Dash", STEP_LIST[0].name); put("Evade", STEP_LIST[1].name);
    for (const [slot, name] of Object.entries(PLAIN)) put(slot as Slot, name);
  }
  // The last move of a combo carries the combo's name in the rules.
  for (const [act, move] of Object.entries(KOMBAT_MOVES)) if ("name" in move) names[act as KombatAct] = move.name;
  return names;
}
/** Golden Kombat: every move a press can start. */
export const KOMBAT_MOVE_NAMES = kombatNames();

import { FIRST_GEN_MINI_IDS, miniName, WORKSHOP_LABEL, WORKSHOP_MINI_IDS, type PlayableMiniId } from "../../shared/minigameCatalog";
import { MenuIcon } from "./MenuIcon";

const SECTIONS = [
  { title: "Neuere Minispiele", ids: WORKSHOP_MINI_IDS.filter(id => !FIRST_GEN_MINI_IDS.includes(id)) },
  { title: "Erste Generation", ids: WORKSHOP_MINI_IDS.filter(id => FIRST_GEN_MINI_IDS.includes(id)) }
];

/** Closed area at the end of the game selection: unfinished minigames, played one at a time and never drawn. */
export function WorkshopShelf({ selected, disabled = false, onSelect }: {
  /** The minigame chosen right now (lobby); without it the buttons simply start one. */
  selected?: PlayableMiniId | null; disabled?: boolean; onSelect: (id: PlayableMiniId) => void;
}) {
  return <details className="workshop">
    <summary className="iw-slab iw-slab--stone shelf-slab">
      <span className="iw-slab__face"><MenuIcon name="tools"/><span className="shelf-slab__copy"><strong>{WORKSHOP_LABEL}</strong><small>{WORKSHOP_MINI_IDS.length} Minispiele zum Ausprobieren</small></span><MenuIcon name="next"/></span>
    </summary>
    <div className="workshop__body">
      <p className="iw-note">Spielbar, aber noch nicht fertig. Diese Minispiele werden nirgends ausgelost.</p>
      {SECTIONS.map(section => <section key={section.title} aria-label={section.title}>
        <h3>{section.title}</h3>
        <div className="workshop__list">
          {section.ids.map(id => <button type="button" key={id} disabled={disabled} aria-pressed={selected === undefined ? undefined : id === selected} onClick={() => onSelect(id)}>{miniName(id)}</button>)}
        </div>
      </section>)}
    </div>
  </details>;
}

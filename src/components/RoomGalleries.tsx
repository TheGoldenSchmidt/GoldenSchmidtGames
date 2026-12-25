import { createContext, Fragment, useContext, useRef, useState, type ReactNode } from "react";
import { characterName, selectableCharacters, type CharacterId } from "../../shared/characters";
import { GAME_GROUPS, getGame } from "../../shared/games";
import { isWorkshopMini, miniName, type PlayableMiniId } from "../../shared/minigameCatalog";
import type { GameId } from "../../shared/types";
import { GameTile } from "./GameTile";
import { WorkshopShelf } from "./WorkshopShelf";
import { CharacterPreview } from "./CharacterPreview";
import { CharacterAvatar } from "./CharacterAvatar";
import { MenuIcon } from "./MenuIcon";

function EntryGallery({title, selection, portrait, initiallyOpen = false, preview, children}: {
  title: string; selection: string; portrait?: ReactNode; initiallyOpen?: boolean; preview?: ReactNode; children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(initiallyOpen);
  return <details className="host-gallery" name="room-entry-gallery" open={initiallyOpen} ref={ref} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{portrait}<span>{title}<strong>{selection}</strong></span><MenuIcon name="next"/></summary>
    {open && preview}
    <div className="game-shelf host-shelf" role="group" aria-label={title} onClick={event => {
      if (!(event.target instanceof Element) || !event.target.closest("button:enabled[aria-pressed]") || !ref.current) return;
      ref.current.open = false;
      ref.current.querySelector("summary")?.focus();
    }}>{children}</div>
  </details>;
}

/** `miniId` comes along when somebody picks an unfinished minigame from the closed area at the end. */
export function GameGallery({gameId, miniId, disabled = false, initiallyOpen = false, onChange}: {
  gameId: GameId; miniId?: PlayableMiniId; disabled?: boolean; initiallyOpen?: boolean; onChange: (id: GameId, miniId?: PlayableMiniId) => void;
}) {
  const workshop = gameId === "free-minigame" && isWorkshopMini(miniId) ? miniId : null;
  return <EntryGallery title="Spiel auswählen" selection={workshop ? miniName(workshop) : getGame(gameId).name} initiallyOpen={initiallyOpen}>
        {GAME_GROUPS.map(group => <Fragment key={group.title}>
          <h3 className="iw-plank game-shelf__group">{group.title}</h3>
          {group.ids.map(id => <GameTile key={id} game={getGame(id)} disabled={disabled} selected={id === gameId && !workshop} onSelect={() => onChange(id)}/>)}
        </Fragment>)}
        <WorkshopShelf selected={workshop} disabled={disabled} onSelect={id => onChange("free-minigame", id)}/>
      </EntryGallery>;
}

/** Ob die Person Admin ist: Figurenwahlen zeigen dann auch die Admin-Entwürfe (`ADMIN_CHARACTERS`). Gesetzt in `App.tsx`. */
export const AdminFigures = createContext(false);

export function CharacterGallery({characterId, previewIndex, title = "Deine Spielfigur", disabled = false, onChange}: {
  characterId?: CharacterId; previewIndex?: number; title?: string; disabled?: boolean; onChange: (id: CharacterId) => void;
}) {
  const characters = selectableCharacters(useContext(AdminFigures));
  return <EntryGallery title={title} selection={characterName(characterId)}
        preview={previewIndex !== undefined && characterId && <CharacterPreview value={characterId} index={previewIndex}/>}
        portrait={<CharacterAvatar id={characterId} decorative/>}>
        {characters.map(character =>
          <button type="button" key={character.id} disabled={disabled} aria-pressed={character.id === characterId}
            onClick={() => onChange(character.id)}>
            <CharacterAvatar id={character.id} decorative/>
            <span className="game-shelf__caption"><strong>{character.name}</strong></span>
          </button>
        )}
      </EntryGallery>;
}

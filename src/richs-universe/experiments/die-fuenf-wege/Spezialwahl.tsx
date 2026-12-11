import { useEffect, useRef, useState } from "react";
import {
  defaultSpecials,
  pieces,
  specialists,
  validRoster,
  type Piece,
} from "../../../../shared/fuenfWege";

export function Spezialwahl({
  roster,
  previous,
  series,
  onChange,
}: {
  roster: Piece[];
  previous?: Piece[];
  series: boolean;
  onChange: (selection: Piece[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState(roster);
  useEffect(() => { dialog.current?.showModal(); }, []);
  function open() {
    setDraft(roster);
    setCustom(false);
    dialog.current?.showModal();
  }
  function choose(next: Piece[]) {
    onChange(next);
    dialog.current?.close();
  }
  const replace = (slot: number, k: Piece) => draft.map((v,i) => i === slot ? k : v);
  return <>
    <button type="button" onClick={open}>Armee anpassen</button>
    <dialog ref={dialog} className="army-window" aria-label="Armee wählen" onCancel={e=>e.preventDefault()}>
      <h2>Armee wählen</h2>
      <p>6 Ritter, 3 adlige Ritter, Spion, Späher und je eine Ritter- und Edelritter-Attrappe sind gesetzt.</p>
      {series && !previous && <p>Zwischen zwei Partien kannst du bis zu zwei Spezialfiguren wechseln oder deine Armee behalten.</p>}
      {previous && <p>Du kannst deine vier Spezialfiguren behalten oder bis zu zwei austauschen.</p>}
      {!custom ? <>
        {!previous && <p>Das voreingestellte Set enthält Bannerträger, Bogenschütze, Beschützer und Armbrustschütze.</p>}
        <button type="button" onClick={()=>choose(previous ?? defaultSpecials)}>{previous ? "Armee behalten" : "Voreingestelltes Set"}</button>
        <button type="button" onClick={()=>setCustom(true)}>{previous ? "Spezialfiguren wechseln" : "Individuelles Set"}</button>
      </> : <>
        <fieldset className="special-choice"><legend>Vier verschiedene Spezialfiguren</legend>
          {draft.map((piece,slot)=><label key={slot}>Platz {slot+1}
            <select value={piece} onChange={e=>setDraft(replace(slot,e.target.value as Piece))}>
              {specialists.map(k=><option key={k} value={k} disabled={!validRoster(replace(slot,k), previous)}>{pieces[k].name}</option>)}
            </select>
          </label>)}
          {previous && <small>Wechsel: {draft.filter(k=>!previous.includes(k)).length} / 2</small>}
        </fieldset>
        <button type="button" onClick={()=>choose(draft)}>Armee übernehmen</button>
        <button type="button" onClick={()=>setCustom(false)}>Zurück zur Auswahl</button>
      </>}
    </dialog>
  </>;
}
export const effectRules =
  "Alle zehn Felder eines Weges müssen offen sein, auch die leeren. Dann greifen Schutz, Verstärkungen und sämtliche Angriffe gemeinsam. Getroffene Angreifer führen ihren Angriff noch aus. Boni richten sich danach nach den Überlebenden. Spion und Späher reagieren sofort. Die Priorität bestimmt die Siegespunkte.";

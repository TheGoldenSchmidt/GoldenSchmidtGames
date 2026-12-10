import {
  pieces,
  specialists,
  validRoster,
  type Piece,
} from "../../../../shared/fuenfWege";

export function Spezialwahl({
  roster,
  previous,
  onChange,
}: {
  roster: Piece[];
  previous?: Piece[];
  onChange: (selection: Piece[]) => void;
}) {
  const replace = (slot: number, piece: Piece) =>
    roster.map((k, i) => (i === slot ? piece : k));
  return (
    <details className="army-customization">
      <summary>Armee anpassen</summary>
      <fieldset className="special-choice">
      <legend>Spezialfiguren</legend>
      <small>7 Ritter und 4 adlige Ritter sind gesetzt. Wähle 4 verschiedene Spezialfiguren.</small>
      {roster.map((piece, slot) => (
        <label key={slot}>
          Platz {slot + 1}
          <select
            value={piece}
            onChange={(e) => onChange(replace(slot, e.target.value as Piece))}
          >
            {specialists.map((k) => (
              <option
                key={k}
                value={k}
                disabled={!validRoster(replace(slot, k), previous)}
              >
                {pieces[k].name}
              </option>
            ))}
          </select>
        </label>
      ))}
      {previous && (
        <small>Wechsel gegenüber der letzten Partie: {roster.filter(k => !previous.includes(k)).length} / 2.</small>
      )}
      </fieldset>
    </details>
  );
}
export const effectRules =
  "Alle zehn Felder eines Weges müssen offen sein, auch die leeren. Dann greifen Schutz, Verstärkungen und sämtliche Angriffe gemeinsam. Getroffene Angreifer führen ihren Angriff noch aus. Boni richten sich danach nach den Überlebenden. Spion und Späher reagieren sofort. Die Priorität bestimmt die Siegespunkte.";

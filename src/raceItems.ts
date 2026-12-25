/** Items in GoldenSchmidts Kart Adventure, gleiche Namen und Texte wie im Spiel (`Racing/KartIcons.cs`; scripts/race-rules-test.ts vergleicht beide). */
export const RACE_ITEMS = [
  ["Blasebalg", "Ein kurzer Turbo."],
  ["Drei Blasebälge", "Drei Turbos nacheinander."],
  ["Goldklumpen", "Rollt geradeaus und prallt ab."],
  ["Drei Goldklumpen", "Drei Würfe nacheinander."],
  ["Spürhammer", "Verfolgt das Kart vor dir."],
  ["Ölkanne", "Ölpfütze hinter dir zum Ausrutschen."],
  ["Amboss", "Fällt auf den Besten außer dir."],
  ["Goldrüstung", "6 Sekunden schnell und unverwundbar."],
  ["Schmelzblitz", "Macht alle anderen klein und langsam."],
  ["Glückswürfel", "Bei einer Eins Pech, sonst Glück."]
] as const;
export const RACE_COINS = "Goldmünzen machen dich schneller, bis zu zehn zählen. Ein Treffer kostet drei.";

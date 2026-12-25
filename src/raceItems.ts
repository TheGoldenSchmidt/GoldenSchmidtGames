/** Items in GoldenSchmidts Kart Adventure, gleiche Namen und Texte wie im Spiel (`Racing/KartIcons.cs`; scripts/race-rules-test.ts vergleicht beide). */
export const RACE_ITEMS = [
  ["Blasebalg", "Ein kurzer Turbo."],
  ["Drei Blasebälge", "Drei Turbos nacheinander."],
  ["Goldklumpen", "Rollt geradeaus und prallt von Banden ab."],
  ["Drei Goldklumpen", "Drei Würfe nacheinander."],
  ["Spürhammer", "Verfolgt das Kart vor dir."],
  ["Ölkanne", "Pfütze hinter dir: Wer hineinfährt, dreht sich."],
  ["Amboss", "Fällt auf Platz 1. Führst du selbst, trifft er Platz 2."],
  ["Goldrüstung", "Sechs Sekunden schnell und unverwundbar."],
  ["Schmelzblitz", "Alle anderen schrumpfen und werden langsamer."],
  ["Glückswürfel", "Bei einer Eins Pech, sonst Glück: Turbo, Gold, Platztausch …"]
] as const;
export const RACE_COINS = "Goldmünzen machen dich schneller, bis zu zehn zählen. Ein Treffer kostet drei.";

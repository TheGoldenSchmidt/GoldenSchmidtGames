/**
 * Unity test games: one shared WebGL build of the Unity project in `unity/GoldenSchmidtUnity`,
 * served from `public/unity/spiele/`; `?spiel=<id>` picks the game (engine and shared assets
 * load once and stay cached). They run alone on one phone against bots, outside rooms, the
 * random pool and the offline cache. Entries with `released` are open to everyone under
 * "Lokal spielen → Rennspiele"; all others are test entries for developers and admins.
 */
import { characterId } from "../shared/characters";
import { energySaving } from "./lib/energy";
import { loadFightControls, legacyKombat } from "./matches/fightControls";

export const UNITY_BUILD = "/unity/spiele/index.html";
/** Shown once above the Unity list. */
export const UNITY_LOAD_NOTE = "Gegen Bots auf diesem Handy. Der erste Start braucht Internet und lädt ca. 18 MB, danach kommen alle Spiele aus dem Cache.";
export const UNITY_GAME_CATALOG = [
  { id: "parcours", name: "Parcours-Probelevel", text: "15 Stationen mit allen Hindernisarten, gebaut in Unity.", note: "Allein" },
  { id: "lava", name: "Floor is Lava", text: "Drei Etagen über der Lava gegen drei Bots, gebaut in Unity.", note: "Gegen Bots" },
  { id: "sumo", name: "Sumo Smash", text: "Schubs die anderen vom Podest über dem See, gebaut in Unity.", note: "Gegen Bots" },
  { id: "bumpercars", name: "Bumper Mayhem", text: "Autoscooter auf der Neonfläche mit Turbo und Item-Kisten, gebaut in Unity.", note: "Gegen Bots" },
  { id: "bombs", name: "Bomb Arena", text: "Bomben, Kettenreaktionen und Extras in der Bombenfabrik, gebaut in Unity.", note: "Gegen Bots" },
  { id: "snowball", name: "Schneeballschlacht", text: "Formen, werfen, Deckung suchen in der Winterarena, gebaut in Unity.", note: "Gegen Bots" },
  { id: "tower", name: "Tower Tumble", text: "Turmrennen mit echter Unity-Physik: Steine kippen, rutschen, stürzen.", note: "Gegen Bots" },
  { id: "towersurvival", name: "Tower Tumble – Survival", text: "Bauen ohne Ziellinie, immer schneller: drei verlorene Steine und du bist raus.", note: "Gegen Bots" },
  { id: "tuerenlotto", name: "Türenlotto", text: "Parcours-Lauf: echte und falsche Türen, Gassen mit Sackgassen und Falltüren.", note: "Gegen Bots" },
  { id: "kreiselkurs", name: "Kreiselkurs", text: "Parcours-Lauf: Drehbalken, fahrende Inseln, Wippen und das Rührwerk.", note: "Gegen Bots" },
  { id: "standhaft", name: "Standhaft", text: "Weiche zwei Drehbalken aus und bleib auf den Fallklappen als Letzte stehen.", note: "Gegen Bots" },
  // Im Raum (Partien, Freies Minispiel, „Lokal spielen“) wählt der Host Unity oder Web; hier die lokalen C#-Fassungen zum Testen.
  { id: "tanks", name: "Tank Trouble", text: "Nutze Abpraller und spreng Ziegelmauern im Panzerlabyrinth.", note: "Gegen Bots" },
  { id: "schulterkampf", name: "Super Schulterkampf", text: "Plattform-Prügelei auf der Schulterinsel mit Waffen vom Himmel, Handy quer.", note: "Gegen Bots", wide: true },
  { id: "goldenkombat", name: "Golden Kombat", text: "Eins gegen eins in der Goldschmiede: drei Fraktionen, Schilde, Ultis und Fatalities, Handy quer.", note: "Gegen Bot", wide: true },
  { id: "kart", name: "GoldenSchmidts Kart Adventure", text: "Party-Kart gegen fünf Bots: driften, Items werfen, Glück haben. Kurze, mittlere und lange Strecken, einzeln oder als Grand Prix.", note: "5 Bots · Rennen", wide: true, released: true,
    rules: "Halte dein Handy quer. Das Kart gibt von selbst Gas, du lenkst mit dem Stick. Halte „Drift“ in der Kurve. Sobald der Auspuff farbig glüht, gibt Loslassen einen Turbo; je länger der Drift, desto stärker. Goldwürfel geben Items (im Pausemenü steht, was sie bewirken), mit dem Stick nach unten wirfst du sie nach hinten. Münzen machen dich etwas schneller, Treffer kosten welche. Tippe auf einer Schanze „Drift“ für einen Trick mit Turbo bei der Landung. Wähle eine feste Strecke oder würfle eine Zufallsstrecke in deiner Wunschlänge: Gleiche Nummer heißt gleiche Strecke. Der Grand Prix reiht drei oder fünf Strecken mit Punkten aneinander." },
  { id: "trickytracks", name: "GoldenSchmidts Tricky Tracks", text: "Zeitfahren mit Drift, Looping und Sprüngen. Kurze, mittlere und lange Strecken, einzeln, im Versus oder als Grand Prix.", note: "Allein oder Versus zu 2–4", wide: true, released: true,
    rules: "Halte dein Handy quer und fahre die Strecke so schnell du kannst. Das Auto gibt von selbst Gas, du lenkst mit dem Stick. Tippe in der Kurve kurz auf „Drift“ und halte den Winkel mit dem Lenken. Fällst du von der Strecke, geht es am letzten Kontrollpunkt weiter. Vier Medaillen warten auf schnelle Zeiten, und beim nächsten Versuch fährt der Geist deiner Bestzeit mit. Im Versus gebt ihr das Handy zu zweit, zu dritt oder zu viert weiter: Jeder Tank reicht für etwa vier Runden, und es fährt immer die schlechteste Zeit, bis sie jemanden überholt oder der Sprit leer ist. Wähle eine feste Strecke oder würfle eine Zufallsstrecke in deiner Wunschlänge: Gleiche Nummer heißt gleiche Strecke. Der Grand Prix reiht drei oder fünf Strecken mit Punkten aneinander." }
  // Neue Einträge mit `pendingBuild: true` erst zusammen mit dem WebGL-Build freischalten, damit die Galerie keine fehlenden Szenen startet.
] as const;

export const UNITY_GAMES = UNITY_GAME_CATALOG.filter(game => !("pendingBuild" in game));
export type UnityGameId = typeof UNITY_GAMES[number]["id"];

export const isUnityGame = (id: unknown): id is UnityGameId => UNITY_GAMES.some(game => game.id === id);

/** Released games: open to everyone, shown as game tiles instead of test entries. */
export const RELEASED_UNITY_GAMES = UNITY_GAME_CATALOG.filter(game => "released" in game);
export const isReleasedUnityGame = (id: UnityGameId) => RELEASED_UNITY_GAMES.some(game => game.id === id);
/** Remaining test entries for developers and admins. */
export const TEST_UNITY_GAMES = UNITY_GAMES.filter(game => !("released" in game));

/** Held sideways: in portrait the frame turns by 90°. */
export const isWideUnityGame = (id: UnityGameId) => UNITY_GAME_CATALOG.some(game => game.id === id && "wide" in game);

/** The figure handed to Unity, which shows every one of the games (GameCast.cs); without a valid choice one by slot. */
export const unityFigure = (chosen: string | undefined, slot = 0) => characterId(chosen, slot);

/** Address of a game in the shared build, with the chosen figure, the motion preference and (fighting games) the fight controls handed over to Unity. `developer`: the racing games also offer the small driver for heat comparisons. */
export function unityGameUrl(id: string, chosen: string | undefined, reducedMotion: boolean, developer = false) {
  const query = new URLSearchParams({ spiel: id });
  if (chosen) query.set("figur", unityFigure(chosen));
  if (reducedMotion) query.set("ruhig", "1");
  if (energySaving()) query.set("sparen", "1");
  if (developer && (id === "kart" || id === "trickytracks")) query.set("fahrer", "wahl");
  if (id === "schulterkampf" || id === "goldenkombat") {
    if (id === "goldenkombat" && legacyKombat()) query.set("layout", "legacy");
    const controls = loadFightControls();
    query.set("steuerung", controls.pad); query.set("tasten", controls.size);
    query.set("bewegung", controls.moveSide); query.set("deckkraft", String(controls.opacity));
  }
  return `${UNITY_BUILD}?${query.toString()}`;
}

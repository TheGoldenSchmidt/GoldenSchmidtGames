/** Frühere klassische Figuren aus Einzelteilen (alpha_-Modelle): nicht mehr wählbar, nur noch Daten und Prüfungen. */
export const CLASSIC_CHARACTERS = [
  {id:"alpha_rick_prime",name:"Prime Rick",color:"#69b6cf"},
  {id:"alpha_morty_smith",name:"Morty Smith",color:"#f6ea61"},
  {id:"alpha_summer_smith",name:"Summer Smith",color:"#db8a53"},
  {id:"alpha_jerry_smith",name:"Jerry Smith",color:"#698c57"},
  {id:"alpha_mr_nimbus",name:"Mr Nimbus",color:"#588bc5"},
  {id:"alpha_scary_terry",name:"Scary Terry",color:"#984e50"},
  {id:"alpha_mr_poopybutthole",name:"Mr Poopybutthole",color:"#dfc658"},
  {id:"alpha_captain_diabetes",name:"Captain Diabetes",color:"#b52e3b"},
  {id:"alpha_doctor_timothy",name:"Doctor Timothy",color:"#79598e"},
  {id:"alpha_the_coon",name:"The Coon",color:"#5d655c"},
  {id:"alpha_eric_cartman",name:"Eric Cartman",color:"#bd2826"},
  {id:"alpha_pupa",name:"Pupa",color:"#e6cb52"},
  {id:"alpha_korvo",name:"Korvo",color:"#79b8de"}
] as const;
/**
 * Animierte Figuren, deren Dateien zum Grundbestand der App gehören; Aussehen in src/three/riggedFigure.ts. Wählbar sind
 * davon nur die in `CHARACTERS`, die übrigen dienen als Ersatzfigur ohne eigene Datei und in der Figurengalerie.
 */
export const RIGGED_CHARACTERS = [
  {id:"rig_malik",name:"Malik",color:"#5f3d2c"},
  {id:"rig_mc_goldie",name:"MC Goldie (alt)",color:"#ffd34d"},
  {id:"rig_lil_schmidt",name:"Lil Schmidt (alt)",color:"#8a7dff"},
  {id:"rig_kiki_komet",name:"Kiki Komet",color:"#ff86c8"},
  {id:"rig_max",name:"Wikinger Max",color:"#a98ae3"},
  {id:"rig_sonnenschmied",name:"TheGoldenSchmidt",color:"#c99a51"}
] as const;
/**
 * Die Figuren der Spiele, für alle wählbar, in der Reihenfolge der Figurenwahl. Je Fraktion (`FIGURE_FACTION` in
 * shared/matches/goldenKombat.ts) genug für beide Seiten. `lab_…`: Modelle in models/lab/, Porträts in characters/lab/.
 */
export const CHARACTERS = [
  {id:"rig_sonnenschmied",name:"TheGoldenSchmidt",color:"#c99a51"},
  {id:"lab_schmidt_forge",name:"TheGoldenSchmidt (neu)",color:"#1f7a5f"},
  {id:"rig_max",name:"Wikinger Max",color:"#a98ae3"},
  {id:"lab_max_forge",name:"Wikinger Max (neu)",color:"#7a4fd0"},
  {id:"lab_goldie_forge",name:"MC Goldie",color:"#e7a72c"},
  {id:"lab_lil_forge",name:"Lil Schmidt",color:"#8a7dff"},
  {id:"lab_kroesus",name:"Krösus",color:"#ff7a10"},
  {id:"lab_mili",name:"The Hot Mili",color:"#f08a3a"}
] as const;
export type ClassicCharacterId=typeof CLASSIC_CHARACTERS[number]["id"];
export type RiggedCharacterId=typeof RIGGED_CHARACTERS[number]["id"];
export const isRiggedCharacter=(id:unknown):id is RiggedCharacterId=>typeof id==="string"&&RIGGED_CHARACTERS.some(c=>c.id===id);
/** Jede Figur, die ein Raum annimmt. */
export type CharacterId=typeof CHARACTERS[number]["id"];
export const isCharacterId=(id:unknown):id is CharacterId=>typeof id==="string"&&CHARACTERS.some(c=>c.id===id);
/** Wählbare Figuren mit nachgeladenem Modell aus models/lab/. */
export type LabCharacterId=Extract<CharacterId,`lab_${string}`>;
export const isLabCharacter=(id:unknown):id is LabCharacterId=>isCharacterId(id)&&id.startsWith("lab_");
/** Bots und Zufallswahl: The Hot Mili spielt nur, wer sie selbst wählt. */
export const BOT_CHARACTERS=CHARACTERS.filter(c=>c.id!=="lab_mili");
export const characterEntry=(id:unknown)=>CHARACTERS.find(c=>c.id===id);
/** Frühere Fassungen einer Figur: Eine gespeicherte Wahl (Konto, laufender Raum) wird zur heutigen. Alle anderen früheren Figuren wählt man neu. */
const REPLACED:Readonly<Record<string,CharacterId>>={lab_mili_codex:"lab_mili",rig_mc_goldie:"lab_goldie_forge",rig_lil_schmidt:"lab_lil_forge",rig_bolt:"rig_max",rig_glubschi:"rig_max"};
/** Eine gespeicherte Wahl, soweit es die Figur noch gibt, sonst ihre Nachfolge (`REPLACED`). */
export const savedCharacter=(id:unknown):CharacterId|undefined=>isCharacterId(id)?id:typeof id==="string"&&Object.hasOwn(REPLACED,id)?REPLACED[id]:undefined;
/** Die gewählte Figur, ohne gültige Wahl eine nach Platz (nie The Hot Mili). */
export const characterId=(id:unknown,index=0):CharacterId=>savedCharacter(id)??BOT_CHARACTERS[index%BOT_CHARACTERS.length].id;
export const characterName=(id:unknown)=>characterEntry(id)?.name??"Figur wählen";
export const characterPortrait=(id:CharacterId|RiggedCharacterId)=>id.startsWith("lab_")?`/characters/lab/${id}.webp`:`/characters/${id}.webp`;
export const randomCharacter=(random:()=>number=Math.random):CharacterId=>BOT_CHARACTERS[Math.min(BOT_CHARACTERS.length-1,Math.max(0,Math.floor(random()*BOT_CHARACTERS.length)))].id;

/** Die 13 freigegebenen alpha_-Modelle (klassische Figuren aus Einzelteilen). */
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
 * Animierte Figuren mit Skelett (Quaternius, CC0, eigene Entwürfe und eigene Modelle wie
 * Wikinger Max); Aussehen in src/three/riggedFigure.ts. Langfristig lösen sie die klassischen Figuren ab.
 */
export const RIGGED_CHARACTERS = [
  {id:"rig_malik",name:"Malik",color:"#5f3d2c"},
  {id:"rig_mc_goldie",name:"MC Goldie",color:"#ffd34d"},
  {id:"rig_lil_schmidt",name:"Lil Schmidt",color:"#8a7dff"},
  {id:"rig_kiki_komet",name:"Kiki Komet",color:"#ff86c8"},
  {id:"rig_max",name:"Wikinger Max",color:"#a98ae3"},
  {id:"rig_sonnenschmied",name:"TheGoldenSchmidt",color:"#c99a51"}
] as const;
export const CHARACTERS = [...CLASSIC_CHARACTERS, ...RIGGED_CHARACTERS] as const;
/**
 * Entwürfe aus der Figurengalerie, die nur Admins in der Figurenwahl sehen (Aussehen: `LAB_FIGURES` in
 * src/three/riggedFigure.ts, Modelle in models/lab/, Porträts in characters/lab/). Nicht in `CHARACTERS`:
 * Bots, Zufallswahl und Ersatzfiguren nehmen sie nie.
 */
export const ADMIN_CHARACTERS = [
  {id:"lab_mili",name:"The Hot Mili",color:"#f08a3a"},
  {id:"lab_schmidt_forge",name:"TheGoldenSchmidt (neu)",color:"#1f7a5f"},
  {id:"lab_max_forge",name:"Wikinger Max (neu)",color:"#7a4fd0"},
  {id:"lab_kroesus",name:"Krösus",color:"#ff7a10"},
  {id:"lab_goldie_forge",name:"MC Goldie (neu)",color:"#e7a72c"}
] as const;
export type ClassicCharacterId=typeof CLASSIC_CHARACTERS[number]["id"];
export type RiggedCharacterId=typeof RIGGED_CHARACTERS[number]["id"];
export const isRiggedCharacter=(id:unknown):id is RiggedCharacterId=>typeof id==="string"&&RIGGED_CHARACTERS.some(c=>c.id===id);
export type AdminCharacterId=typeof ADMIN_CHARACTERS[number]["id"];
export const isAdminCharacter=(id:unknown):id is AdminCharacterId=>typeof id==="string"&&ADMIN_CHARACTERS.some(c=>c.id===id);
/** Jede Figur, die ein Raum annimmt: die freigegebenen und die Admin-Entwürfe. */
export type CharacterId=typeof CHARACTERS[number]["id"]|AdminCharacterId;
export const isCharacterId=(id:unknown):id is CharacterId=>typeof id==="string"&&(CHARACTERS.some(c=>c.id===id)||isAdminCharacter(id));
/** Die Figuren einer Figurenwahl: alle freigegebenen, für Admins dahinter die Admin-Entwürfe. */
export const selectableCharacters=(admin:boolean)=>admin?[...CHARACTERS,...ADMIN_CHARACTERS]:CHARACTERS;
/** Darf diese Person die Figur wählen (Admin-Entwürfe nur Admins)? */
export const isSelectableCharacter=(id:unknown,admin:boolean):id is CharacterId=>isCharacterId(id)&&(admin||!isAdminCharacter(id));
export const characterEntry=(id:unknown)=>[...CHARACTERS,...ADMIN_CHARACTERS].find(c=>c.id===id);
/** Entfernte Figuren und wer eine gespeicherte Wahl (Konto, laufender Raum) übernimmt. */
const REPLACED:Readonly<Record<string,CharacterId>>={lab_mili_codex:"lab_mili",rig_jonas:"rig_malik",rig_erik:"rig_malik",rig_amara:"rig_kiki_komet",rig_lena:"rig_kiki_komet",rig_zoe:"rig_kiki_komet",rig_bolt:"rig_max",rig_glubschi:"rig_max"};
/** Eine gespeicherte Wahl, soweit es die Figur noch gibt, sonst ihre Nachfolge (`REPLACED`). */
export const savedCharacter=(id:unknown):CharacterId|undefined=>isCharacterId(id)?id:typeof id==="string"&&Object.hasOwn(REPLACED,id)?REPLACED[id]:undefined;
export const characterId=(id:unknown,index=0):CharacterId=>savedCharacter(id)??CHARACTERS[index%CHARACTERS.length].id;
export const characterName=(id:unknown)=>characterEntry(id)?.name??"Figur wählen";
export const characterPortrait=(id:CharacterId)=>isAdminCharacter(id)?`/characters/lab/${id}.png`:`/characters/${id}.png`;
export const randomCharacter=(random:()=>number=Math.random):CharacterId=>CHARACTERS[Math.min(CHARACTERS.length-1,Math.max(0,Math.floor(random()*CHARACTERS.length)))].id;

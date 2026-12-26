import {readFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import sources from "../src/figures/data/approved-sources.json";
import assert from "node:assert/strict";
import * as T from "three";
import { ADMIN_CHARACTERS, CHARACTERS as ALL_CHARACTERS, CLASSIC_CHARACTERS as CHARACTERS, RIGGED_CHARACTERS, characterEntry, characterId, characterName, characterPortrait, isAdminCharacter, isCharacterId, isRiggedCharacter, isSelectableCharacter, randomCharacter, savedCharacter, selectableCharacters } from "../shared/characters";
import { ADMIN_ONLY, BREAST_SPRING, FIGURE_SPECS, FORGE_FIGURES, texturedModel, LAB_FIGURES, OWN_LOOPS, OWN_SHOTS, OWN_SHOWN, RIGGED_SPECS, breastSprings, isLabFigure, looksOf, ownModel, riggedFigure, riggedIdFor, STAND_INS, withStand, type CharacterKit, type LoopState, type OneShot } from "../src/three/riggedFigure";
import { ANIMATION_STYLES, MILI_PACK } from "../src/three/animationStyles";
import { RIGGED_LOOPS, RIGGED_SHOTS } from "../src/figures/riggedAnimations";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { checkCombatAnimations } from "./combat-animations-test";
import { checkUnityCombatClips } from "./unity-combat-clips-test";
import { checkCombatPilot } from "./combat-pilot-test";
import { checkCombatPilot2 } from "./combat-pilot2-test";
import { checkCombatPilot3 } from "./combat-pilot3-test";
import { checkCombatPilot4 } from "./combat-pilot4-test";
import { checkCombatPilot5 } from "./combat-pilot5-test";
import { checkCombatPilot6 } from "./combat-pilot6-test";
import { checkCombatPilot7 } from "./combat-pilot7-test";
import { checkCombatPilot8 } from "./combat-pilot8-test";
import { checkPilotThemes } from "./pilot-themes-test";
import { checkMiliFight } from "./mili-fight-test";
import { checkCombatSolid } from "./combat-solid-test";
import { checkSonnenschmied } from "./sonnenschmied-test";
import { access } from "node:fs/promises";
import { getFigure,preloadFigures } from "../src/figures/catalog";
import {buildOptimizedFigure} from "../src/figures/optimizedFigure";
import {figureCharacter} from "../src/figures/character";
import { buildFigure } from "../src/figures/CardFigure";
import { createAnimationPlayer } from "../src/figures/AnimationPlayer";
import { resolveFigure, validateFigure } from "../src/figures/resolve";
import type { FigureBase, FigureVariant } from "../src/figures/types";

assert.equal(isCharacterId("../../secret"),false);
assert.equal(characterId("unknown",1),"alpha_morty_smith");
await preloadFigures(CHARACTERS.map(c=>c.id));
assert.equal(CHARACTERS.length,13);
assert.deepEqual(CHARACTERS.map(c=>c.id),sources.map(s=>s.id));
assert.deepEqual((await readdir(new URL("../src/figures/data/figures/",import.meta.url))).sort(),CHARACTERS.map(c=>c.id+".json").sort());
for(const source of sources){const bytes=await readFile(new URL(`../src/figures/data/figures/${source.id}.json`,import.meta.url));assert.equal(createHash("sha256").update(bytes).digest("hex"),source.sha256);}

assert.equal(isCharacterId("kenny_mccormick"),false);
// Animierte Figuren: eigenes Register hinter den klassischen, je ein Aussehen und ein Vorschaubild.
assert.equal(RIGGED_CHARACTERS.length,6);assert.equal(ALL_CHARACTERS.length,19);
assert.deepEqual(ALL_CHARACTERS.slice(0,13).map(c=>c.id),CHARACTERS.map(c=>c.id),"Klassische Figuren behalten ihre Reihenfolge (Standardfigur je Platz)");
assert.deepEqual(Object.keys(RIGGED_SPECS).sort(),RIGGED_CHARACTERS.map(c=>c.id).sort());
for(const entry of RIGGED_CHARACTERS){
  assert.match(entry.id,/^rig_[a-z_]+$/);assert.ok(isCharacterId(entry.id)&&isRiggedCharacter(entry.id));assert.ok(!isRiggedCharacter("alpha_morty_smith"));
  await access(new URL(`../public${characterPortrait(entry.id)}`,import.meta.url));
}
assert.equal(new Set(ALL_CHARACTERS.map(c=>c.name)).size,19,"Namen sind eindeutig");
// Gewählte animierte Figur bleibt; klassische Wahl bekommt in Skelett-Szenen eine Ersatzfigur je Farbplatz.
assert.equal(riggedIdFor("rig_max",3),"rig_max");assert.equal(riggedIdFor("alpha_morty_smith",1),"rig_kiki_komet");assert.equal(riggedIdFor(undefined,7),"rig_mc_goldie");
assert.ok(STAND_INS.every(id=>FIGURE_SPECS[id].kind==="human"),"Ersatzfiguren kommen ohne eigene Datei aus");

// Entwürfe: in der Galerie. Admins wählen einige davon auch im Spiel (ADMIN_CHARACTERS: The Hot Mili und die Schmiede-
// Figuren), Spiele laden dann ihre Datei, Unity dieselbe Datei zur Laufzeit (LabFigures.cs, nicht im Build). Die
// übrigen sind nicht wählbar (im Spiel ein Basismensch, nicht in Unity). Nicht im allgemeinen Register.
const PLAYED_DRAFTS=["lab_mili","lab_schmidt_forge","lab_max_forge","lab_kroesus","lab_goldie_forge"];
const figureJs=await readFile(new URL(`../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Common/Figure.cs`,import.meta.url),"utf8");
// Nachgeladene Figuren ersetzen in Unity ihren Platzhalter und brauchen die Spielerfarbe danach noch einmal.
assert.match(figureJs,/void Become\(GameObject template\)[\s\S]*?bodies = model[^\n]*\n\s*Tint\(\);[\s\S]*?Changed\?\.Invoke/,"Unity: nachgeladene Figuren tragen die Spielerfarbe");
const labUnity=await readFile(new URL(`../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Common/LabFigures.cs`,import.meta.url),"utf8");
for(const {id} of LAB_FIGURES){
  const admin=PLAYED_DRAFTS.includes(id);
  assert.match(id,/^lab_[a-z_]+$/);assert.ok(isLabFigure(id)&&!isRiggedCharacter(id)&&!ALL_CHARACTERS.some(c=>c.id===id),`${id}: nicht im allgemeinen Register`);
  assert.equal(isCharacterId(id),admin,`${id}: ${admin?"für Admins wählbar":"nicht wählbar"}`);
  assert.equal(isSelectableCharacter(id,true),admin,`${id}: Wahl der Admins`);assert.equal(isSelectableCharacter(id,false),false,`${id}: nicht für Spieler und Entwickler`);
  assert.equal(riggedIdFor(id,1),"rig_kiki_komet",`${id}: Skelettwahl ohne Entwurf bleibt eine Ersatzfigur`);
  await access(new URL(`../public/characters/lab/${id}.png`,import.meta.url));
  const spec=FIGURE_SPECS[id];assert.ok(spec.kind==="own"&&spec.file.startsWith("lab/"),`${id}: Dateien in models/lab/ (nicht vorgeladen)`);
  assert.ok(!figureJs.includes(id),`${id}: kein Prefab in Unity`);
  const unity=labUnity.match(new RegExp(`new Spec \\{ id = "${id}", file = "([^"]+)"(?:, rig = "([a-z_]+)")?(?:, fight = "([^"]+)")? \\}`));
  assert.equal(!!unity,admin,`${id}: ${admin?"Unity lädt die Datei der App":"nicht in Unity"}`);
  if(unity){
    assert.equal(unity[1],spec.file,`${id}: Unity lädt dieselbe Datei wie die App`);
    // Kampfclips: über das Max-Skelett aus dem Build oder aus einer eigenen Datei der App.
    assert.equal(unity[2],id==="lab_mili"?undefined:"rig_max",`${id}: Zustände in Unity`);
    assert.equal(unity[3]&&`${unity[3]}.glb`,id==="lab_mili"?MILI_PACK:undefined,`${id}: eigene Kampfclips in Unity`);
  }
}
assert.ok(!Object.keys(RIGGED_SPECS).some(isLabFigure));
// The Hot Mili sehen auch in der Galerie nur Admins (ADMIN_ONLY). Figurenwahl (ADMIN_CHARACTERS) mit Porträt aus
// characters/lab/. Bots, Zufallswahl und Ersatzfiguren nehmen sie nie.
assert.deepEqual(ADMIN_ONLY,["lab_mili"]);assert.equal(characterName("lab_mili"),"The Hot Mili");assert.ok(ADMIN_ONLY.every(isLabFigure));
assert.deepEqual(ADMIN_CHARACTERS.map(c=>c.id),PLAYED_DRAFTS);
for(const entry of ADMIN_CHARACTERS){
  assert.ok(isAdminCharacter(entry.id)&&!isAdminCharacter("rig_max"));
  assert.equal(LAB_FIGURES.find(f=>f.id===entry.id)?.name,entry.name,`${entry.id}: Galerie und Figurenwahl mit demselben Namen`);
  assert.equal(characterName(entry.id),entry.name);assert.equal(characterEntry(entry.id),entry);assert.equal(characterId(entry.id,3),entry.id);
  assert.equal(characterPortrait(entry.id),`/characters/lab/${entry.id}.png`);
}
// Die frühere zweite Fassung gibt es nicht mehr: Eine gespeicherte Wahl (Konto, laufender Raum) wird zu The Hot Mili.
assert.ok(!isCharacterId("lab_mili_codex"));assert.equal(savedCharacter("lab_mili_codex"),"lab_mili");assert.equal(characterId("lab_mili_codex",3),"lab_mili");
assert.equal(savedCharacter("rig_max"),"rig_max");
// Entfernte Figuren: nirgends mehr wählbar, eine gespeicherte Wahl bekommt eine vorhandene Figur.
for(const id of ["rig_jonas","rig_amara","rig_erik","rig_lena","rig_zoe","rig_bolt","rig_glubschi"]){assert.ok(!isCharacterId(id)&&!characterEntry(id),`${id}: entfernt`);assert.ok(isRiggedCharacter(savedCharacter(id)),`${id}: Nachfolge`);assert.equal(riggedIdFor(id,2),savedCharacter(id));}
assert.equal(savedCharacter("gibt_es_nicht"),undefined);assert.equal(savedCharacter(undefined),undefined);
assert.deepEqual(selectableCharacters(false),ALL_CHARACTERS);
assert.deepEqual(selectableCharacters(true).map(c=>c.id),[...ALL_CHARACTERS,...ADMIN_CHARACTERS].map(c=>c.id),"Admin-Entwürfe hinter allen freigegebenen Figuren");
assert.equal(new Set(selectableCharacters(true).map(c=>c.name)).size,selectableCharacters(true).length,"Namen sind eindeutig");
for(let i=0;i<60;i++){assert.ok(!isAdminCharacter(characterId(undefined,i)),"Ersatzfigur nie ein Admin-Entwurf");assert.ok(!isAdminCharacter(randomCharacter(()=>i/60)),"Zufallswahl nie ein Admin-Entwurf");}
for(const id of ["rig_max","rig_sonnenschmied","alpha_korvo"])assert.ok(isSelectableCharacter(id,false)&&isSelectableCharacter(id,true));

// Dateien mit eigenen Materialien und Texturen (The Hot Mili). Node lädt keine Bilder, daher ohne Texturen geprüft.
const withoutTextures=(bytes:Buffer)=>{
  const size=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+size).toString("utf8"));
  const strip=(o:Record<string,unknown>)=>{for(const key of Object.keys(o)){if(/Texture$/.test(key))delete o[key];else if(o[key]&&typeof o[key]==="object")strip(o[key] as Record<string,unknown>);}};
  delete json.images;delete json.textures;delete json.samplers;strip(json.materials);
  // Länge in Bytes (UTF-8: Umlaute in den Namen des Aussehens), mit Leerzeichen auf ein Vielfaches von 4 aufgefüllt.
  let text=Buffer.from(JSON.stringify(json));if(text.length%4)text=Buffer.concat([text,Buffer.alloc(4-text.length%4,0x20)]);
  const out=Buffer.concat([Buffer.alloc(20),text,bytes.subarray(20+size)]);
  out.write("glTF",0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(text.length,12);out.write("JSON",16);
  return out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength);
};
// Eigene Modelle (Wikinger Max und Entwürfe): eigene Clips, jeder Spielzustand auf einem vorhandenen Clip, Sprungteile ohne Hüfthub.
const maxBones:string[]=[];
for(const [id,spec] of Object.entries(FIGURE_SPECS)){
  if(spec.kind!=="own")continue;
  if (id === "rig_sonnenschmied") {
    assert.equal(characterName(id), "TheGoldenSchmidt");
    assert.ok(spec.textured);
    await checkSonnenschmied(id, spec.file);
    continue;
  }
  const bytes=await readFile(new URL(`../public/models/${spec.file}.glb`,import.meta.url));
  // Eigene Materialien in der Datei (The Hot Mili, auf Codex' Körper) oder feste Farbpalette als Textur daneben.
  if(!spec.textured)await access(new URL(`../public/models/tex/${spec.file}.png`,import.meta.url));
  await access(new URL(`../${spec.source.replace(/ --[a-z-]+$/,"")}`,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(spec.textured?withoutTextures(bytes):bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  if(spec.textured){
    const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString("utf8")) as {images?:unknown[]};
    assert.ok((json.images?.length??0)>0,`${id}: Texturen in der Datei`);
  }
  const clips=new Map(gltf.animations.map(c=>[c.name,c]));
  for(const clip of [...Object.values(OWN_LOOPS).map(l=>l.clip),...Object.entries(OWN_SHOTS).filter(([shot])=>shot!=="taunt").map(([,clip])=>clip),"idle","run","jump","punch"])assert.ok(clips.has(clip!),`${id}: Clip ${clip}`);
  // Hintern zeigen bringt nur der Stil Claude mit; mit den Clips des Modells (Codex) steht Max dafür. Milis eigene Clips und die der Schmiede-Figuren sind Claudes.
  const forge=(FORGE_FIGURES as readonly string[]).includes(id),caped=forge&&!spec.skeleton,claudeOwn=id==="lab_mili"||forge,breasts=id==="lab_mili";
  assert.equal(clips.has("taunt"),claudeOwn,`${id}: taunt-Clip nur bei Claudes eigenen Clips`);
  // Unity: dieselbe Figur mit einem Material (Kontur als zweites Material), Prefab und Zulassung in Figure.Spawn.
  const unity=`../unity/GoldenSchmidtUnity/Assets/GSG`;
  if(!isLabFigure(id)){
  const unityBytes=await readFile(new URL(`${unity}/Models/${spec.file}.glb`,import.meta.url));
  const unityJson=JSON.parse(unityBytes.subarray(20,20+unityBytes.readUInt32LE(12)).toString("utf8")) as {animations:{name:string}[];materials:{name:string}[]};
  assert.deepEqual(unityJson.animations.map(a=>a.name).sort(),[...clips.keys()].sort(),`${id}: Unity-Clips wie in der App (node scripts/assets/build-own-figures.mjs)`);
  assert.deepEqual(unityJson.materials.map(m=>m.name),["palette"],`${id}: Unity-Modell mit einem Material`);
  assert.ok((await readFile(new URL(`${unity}/Models/tex/${spec.file}.png`,import.meta.url))).equals(await readFile(new URL(`../public/models/tex/${spec.file}.png`,import.meta.url))),`${id}: Unity-Palette aktuell`);
  await access(new URL(`${unity}/Resources/GSG/Figures/${id}.prefab`,import.meta.url));
  assert.match(await readFile(new URL(`${unity}/Scripts/Runtime/Common/Figure.cs`,import.meta.url),"utf8"),new RegExp(`OwnIds = \\{[^}]*"${id}"`),`${id}: in Figure.OwnIds`);
  }
  assert.deepEqual(OWN_SHOWN.loops.map(state=>OWN_LOOPS[state].clip),["idle","run","air"]);
  // Was das Modell nicht hat, steht: Dauerzustände auf idle, Einmal-Aktionen ohne eigenen Clip als kurzes Stehen.
  for(const [state,{clip}] of Object.entries(OWN_LOOPS))assert.equal(clip,state==="jog"||state==="sprint"?"run":state==="air"?"air":"idle",`${id}: ${state}`);
  assert.deepEqual(Object.keys(OWN_SHOTS).sort(),["jump","jumpStart","land","punch","taunt"]);
  const materials=new Set<string>();gltf.scene.traverse(o=>{if(o instanceof T.Mesh)materials.add((o.material as T.Material).name);});
  // Schmiede-Figuren: eine gebackene Textur für alles, dazu Glas (Brille) und, wo die Spielerfarbe wirkt, "tint".
  if(forge)assert.deepEqual([...materials].filter(n=>n!=="glass").sort(),["main",...(spec.tint?["tint"]:[])],`${id}: Materialien`);
  else if(spec.textured)assert.ok(materials.size>5&&![...materials].some(n=>["fabric","hardware"].includes(n)),`${id}: eigene Materialien bleiben`);
  else assert.deepEqual([...materials].sort(),["fabric","hardware"],`${id}: Materialien`);
  // Handytauglich: höchstens 45 000 sichtbare Dreiecke, bei Aussehen, das Netze ein- und ausblendet, in jeder Zusammenstellung.
  // Gemalte Texturen (Gesichter der Entwürfe) weich gefiltert, Farbpaletten scharf.
  const outfits=looksOf(gltf.scene).filter(g=>g.options.some(o=>o.hide)).reduce((sets,g)=>sets.flatMap(s=>g.options.map(o=>({name:`${s.name} (${o.name})`,hidden:new Set([...s.hidden,...o.hide??[]])}))),[{name:"",hidden:new Set<string>()}]);
  for(const {name,hidden} of outfits){
    let triangles=0;gltf.scene.traverse(o=>{if(o instanceof T.Mesh&&!hidden.has(o.name))triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
    assert.ok(triangles<=45000,`${id}${name}: ${triangles} Dreiecke (höchstens 45 000)`);
  }
  if(!spec.textured){
    let painted=false;gltf.scene.traverse(o=>{painted||=o.userData.paintedTexture===true;});
    assert.equal(painted,id==="lab_max_claude"||id==="lab_max_q",`${id}: gemalte Textur`);
    const map=new T.Texture();ownModel(gltf.scene,gltf.animations,map);
    assert.equal(map.minFilter,painted?T.LinearMipmapLinearFilter:T.NearestFilter,`${id}: Texturfilter`);assert.equal(map.generateMipmaps,painted);
  }
  // Prototyp-Skelett: Bodenknochen als erstes Gelenk, drei Rückenknochen (Hals und Schultern am oberen), Daumen und Fingergruppe mit Gewichten.
  const skinned:T.SkinnedMesh[]=[];gltf.scene.traverse(o=>{if((o as T.SkinnedMesh).isSkinnedMesh)skinned.push(o as T.SkinnedMesh);});
  const joints=skinned[0].skeleton.bones,parentOf=(name:string)=>joints.find(b=>b.name===name)?.parent?.name;
  assert.equal(joints[0].name,"Root",`${id}: Bodenknochen zuerst`);const count=breasts?31:caped?40:27;assert.equal(joints.length,count,`${id}: ${count} Knochen`);
  // Entwürfe auf Max' Skelett: dieselben Knochen an denselben Eltern, damit seine Clips und Stile passen (sie binden per Name).
  // Mili: dasselbe Prototyp-Skelett plus zwei Brustknochen am oberen Rückenknochen und zwei Pobacken an der Hüfte, die zwei
  // Drittel der Oberschenkeldrehung mitgehen (eigene Ruhelage, daher eigene Clips).
  const tree=joints.map(b=>`${b.name==="Root"?"-":parentOf(b.name)}>${b.name}`).sort();
  if(id==="rig_max")maxBones.push(...tree);else if(spec.skeleton)assert.deepEqual(tree,maxBones,`${id}: Skelett von Wikinger Max`);
  // Mit Umhang: dasselbe Skelett plus Schulterplatte und vier Ketten zu drei Knochen am oberen Rückenknochen (clothChains).
  else if(caped){
    const extra=/>(PauldronR|Cape\d+)$/;
    assert.deepEqual(tree.filter(b=>!extra.test(b)),maxBones,`${id}: Skelett von Wikinger Max`);assert.equal(tree.filter(b=>extra.test(b)).length,13,`${id}: Schulterplatte und Umhang`);
  }
  else if(breasts){
    assert.deepEqual(tree.filter(b=>!/>(Breast|Glute)[LR]$/.test(b)),maxBones,`${id}: Prototyp-Skelett`);
    for(const side of ["L","R"]){
      assert.equal(parentOf("Breast"+side),"UpperChest");assert.equal(parentOf("Glute"+side),"Hips");
      const follow=joints.find(b=>b.name==="Glute"+side)!.userData.follow;
      assert.ok(follow?.bone==="UpperLeg"+side&&follow.share>.5&&follow.share<.8,`${id}: Glute${side} folgt dem Oberschenkel`);
    }
  }
  assert.equal(parentOf("Hips"),"Root");assert.equal(parentOf("UpperChest"),"Chest");
  for(const name of ["Neck","ShoulderL","ShoulderR"])assert.equal(parentOf(name),"UpperChest",`${id}: ${name} am oberen Rückenknochen`);
  for(const side of ["L","R"])for(const piece of ["Thumb","Fingers"]){
    assert.equal(parentOf(piece+side),"Hand"+side);
    const joint=joints.findIndex(b=>b.name===piece+side);
    assert.ok(skinned.some(m=>{const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;for(let i=0;i<si.count;i++)for(let k=0;k<4;k++)if(si.getComponent(i,k)===joint&&sw.getComponent(i,k)>.99)return true;return false;}),`${id}: ${piece}${side} bewegt Teile der Hand`);
  }
  // Hüfthöhe: der ganze Sprung hebt die Figur an, die Teile fürs Spiel nicht (die Spielphysik hebt sie schon).
  const hip=(name:string)=>{const track=clips.get(name)!.tracks.find(t=>t.name.endsWith(".position"))!,up=[0,1,2].reduce((a,k)=>Math.abs(track.values[k])>Math.abs(track.values[a])?k:a,0);return track.values.filter((_,i)=>i%3===up);};
  const rest=hip("idle")[0];
  assert.ok(Math.max(...hip("jump"))>rest+.15,`${id}: ganzer Sprung hebt die Hüfte`);
  for(const piece of ["jumpStart","air","land"])assert.ok(Math.max(...hip(piece))<=rest+1e-6,`${id}: ${piece} ohne Hüfthub`);
  // Als Spielfigur: 1,65 groß, Füße am Boden, Blick nach +Z; Zustände ohne eigenen Clip ändern nichts.
  const kit={own:{[spec.file]:spec.textured?texturedModel(gltf.scene,gltf.animations):ownModel(gltf.scene,gltf.animations,null)}} as unknown as CharacterKit;
  const fig=riggedFigure(kit,id,0,0xff0000,1.65);assert.equal(fig.group.userData.characterId,id);
  const box=()=>{fig.group.updateMatrixWorld(true);return new T.Box3().setFromObject(fig.group,true);},stand=box();
  assert.ok(Math.abs(stand.max.y-stand.min.y-1.65)<.01&&Math.abs(stand.min.y)<.01,`${id}: Größe und Bodenkontakt`);
  const hips=fig.group.getObjectByName("Hips")!,toes=fig.group.getObjectByName("ToesL")!,at=(o:T.Object3D)=>o.getWorldPosition(new T.Vector3());
  assert.ok(at(toes).z>at(hips).z,`${id}: Blick nach +Z`);
  const standHip=at(hips).y;
  fig.play("jumpStart");fig.setLoop("air");for(let i=0;i<40;i++){fig.update(1/30);assert.ok(at(hips).y<=standHip+.01,`${id}: Sprung im Spiel ohne doppelte Höhe`);}
  fig.play("land");fig.setLoop("jog");fig.update(.5);fig.setLoop("sprint",1.2);fig.update(.1);fig.play("punch");fig.update(.2);
  // Fehlende Animationen: Klettern, Hängen, Treffer, Ausscheiden … zeigen die Stehpose (Hüfte auf Standhöhe, Füße am Boden).
  const standing=()=>{const b=box();assert.ok(Math.abs(at(hips).y-standHip)<.03&&Math.abs(b.min.y)<.03,`${id}: steht`);};
  for(const state of ["climb","hang","slide","push","crouchWalk","drive","dance"] as const){fig.setLoop(state,2);fig.update(.5);standing();}
  for(const shot of ["hit","hitLight","roll","death","dash","cheer","slideStart"] as const){fig.play(shot);fig.update(.3);standing();assert.equal(fig.group.userData.animation,shot);fig.update(.5);assert.equal(fig.group.userData.animation,"dance",`${id}: nach ${shot} zurück`);}
  let top=0;fig.setLoop("idle");fig.update(1);fig.play("jump");for(let i=0;i<40;i++){fig.update(1/30);top=Math.max(top,at(hips).y);}
  assert.ok(top>standHip+.1,`${id}: Jubeln springt aus eigener Kraft`);
  fig.dispose();

  // Animationsstile (Galerie, node scripts/assets/build-max-styles.mjs): die Clips des Modells zuerst, dann Laborsätze aus models/lab/.
  const styles=ANIMATION_STYLES[id as keyof typeof ANIMATION_STYLES]??[];
  if(!styles.length)continue;
  assert.ok(!styles[0].file&&!styles[0].byState,`${id}: erster Stil sind die Clips des Modells`);
  const bones=new Set<string>();gltf.scene.traverse(o=>{if((o as T.Bone).isBone)bones.add(o.name);});
  for(const style of styles.slice(1)){
    assert.match(style.file!,/^lab\/[a-z_]+\.[a-z]+\.glb$/,`${id}/${style.id}: Datei in models/lab/ (nicht vorgeladen)`);
    const labBytes=await readFile(new URL(`../public/models/${style.file}`,import.meta.url));
    const lab=await new GLTFLoader().parseAsync(labBytes.buffer.slice(labBytes.byteOffset,labBytes.byteOffset+labBytes.byteLength),"");
    const set=new Map(lab.animations.map(c=>[c.name,c]));
    for(const clip of lab.animations)for(const track of clip.tracks)assert.ok(bones.has(track.name.split(".")[0]),`${id}/${style.id}: ${track.name} trifft einen Knochen`);
    // Gleiche Clipnamen wie das Modell, oder (byState) jeder Spielzustand wie beim Basisskelett.
    const wanted=style.byState?[...RIGGED_LOOPS.map(a=>a.clip as string),...RIGGED_SHOTS.map(a=>a.clip as string).filter(c=>c!=="jump")]:[...clips.keys()];
    for(const clip of wanted)assert.ok(set.has(clip),`${id}/${style.id}: Clip ${clip}`);
    if(!style.byState){
      const labHip=(name:string)=>{const track=set.get(name)!.tracks.find(t=>t.name.endsWith(".position"))!,up=[0,1,2].reduce((a,k)=>Math.abs(track.values[k])>Math.abs(track.values[a])?k:a,0);return track.values.filter((_,i)=>i%3===up);};
      assert.ok(Math.max(...labHip("jump"))>labHip("idle")[0]+.15,`${id}/${style.id}: ganzer Sprung hebt die Hüfte`);
      for(const piece of ["jumpStart","air","land"])assert.ok(Math.max(...labHip(piece))<=labHip("idle")[0]+1e-6,`${id}/${style.id}: ${piece} ohne Hüfthub`);
    }
    // Als Figur: gleiche Größe wie mit den eigenen Clips, Füße am Boden; vorhandene Zustände spielen, fehlende stehen.
    const styled=riggedFigure(kit,id,0,0xff0000,1.65,{clips:withStand(lab.animations),byState:style.byState});
    const sb=()=>{styled.group.updateMatrixWorld(true);return new T.Box3().setFromObject(styled.group,true);},sh=styled.group.getObjectByName("Hips")!;
    const standing=sb(),standY=at(sh).y;
    assert.ok(Math.abs(standing.min.y)<.03&&Math.abs(standing.max.y-standing.min.y-1.65)<.06,`${id}/${style.id}: Größe und Bodenkontakt`);
    const plays=(state:LoopState)=>{styled.setLoop(state);styled.update(.6);return Math.abs(at(sh).y-standY)>.05;};
    if(style.byState){assert.ok(plays("crouch"),`${id}/${style.id}: Hocken senkt die Hüfte`);assert.ok(plays("drive"),`${id}/${style.id}: Fahren sitzt`);}
    else{for(const state of ["crouch","drive","climb"] as LoopState[])assert.ok(!plays(state),`${id}/${style.id}: ${state} steht`);}
    styled.setLoop("idle");styled.update(1);
    for(const shot of ["punch","jumpStart","land",...(style.byState?["roll","hit"]:["hit"])] as OneShot[]){styled.play(shot);styled.update(.1);assert.equal(styled.group.userData.animation,shot,`${id}/${style.id}: ${shot}`);styled.update(3);}
    // Hintern zeigen (Claude, auf Quaternius übertragen): Rücken nach vorn, Füße am Boden, am Ende wieder vorn.
    assert.ok(set.has("taunt"),`${id}/${style.id}: Clip taunt`);
    const turned=()=>{styled.group.updateMatrixWorld(true);return at(styled.group.getObjectByName("UpperLegL")!).x<at(styled.group.getObjectByName("UpperLegR")!).x;};
    styled.play("taunt");styled.update(1.2);assert.equal(styled.group.userData.animation,"taunt");
    assert.ok(turned(),`${id}/${style.id}: taunt dreht den Rücken nach vorn`);assert.ok(Math.abs(sb().min.y)<.05,`${id}/${style.id}: taunt mit Füßen am Boden`);
    styled.update(2);styled.update(.5);assert.ok(!turned(),`${id}/${style.id}: taunt endet wieder vorn`);
    styled.dispose();
  }
}
// Brustfeder (eigene Modelle mit BreastL/BreastR): schwingt der Brustkorb, schwingen die Brüste nach (höchstens maxAngle),
// in Ruhe zurück in die Ruhelage; ein Sprung der Figur an einen anderen Ort startet die Feder neu; ohne Brustknochen keine Feder.
{
  const swing=(bone:T.Bone,rest:T.Quaternion)=>2*Math.acos(Math.min(1,Math.abs(bone.quaternion.clone().multiply(rest.clone().invert()).w)));
  const model=new T.Group(),chest=new T.Bone(),breast=new T.Bone();chest.name="UpperChest";breast.name="BreastL";breast.position.set(.06,0,.08);breast.userData.spring={tip:[0,0,.09]};
  chest.add(breast);model.add(chest);
  assert.equal(breastSprings(new T.Group().add(new T.Bone())),undefined,"ohne Brustknochen keine Feder");
  const spring=breastSprings(model)!,rest=breast.quaternion.clone();let most=0;
  for(let i=0;i<180;i++){chest.position.y=.04*Math.sin(i/60*2*Math.PI*3);spring(1/60);most=Math.max(most,swing(breast,rest));}
  assert.ok(most>.05&&most<=BREAST_SPRING.maxAngle+1e-6,`Feder schwingt beim Hüpfen (${most.toFixed(3)} rad)`);
  for(let i=0;i<120;i++)spring(1/60);assert.ok(swing(breast,rest)<.01,"Feder kommt in Ruhe zurück");
  chest.position.set(5,0,0);spring(1/60);assert.ok(swing(breast,rest)<1e-6,"Ortswechsel startet die Feder neu");
  // An Mili: Joggen bewegt die Brüste sichtbar, Stehen kaum; mit reduzierter Bewegung bleiben sie fest, der Körper spielt gleich.
  const gltf=await new GLTFLoader().parseAsync(withoutTextures(await readFile(new URL(`../public/models/lab/mili.glb`,import.meta.url))),"");
  const kit={own:{"lab/mili":texturedModel(gltf.scene,gltf.animations)}} as unknown as CharacterKit;
  checkMiliSprings("lab_mili",kit,gltf.scene);
  // Aussehen (Galerie): nur die Farbe des Kleids; sie verschiebt die Textur einer Kopie des Materials.
  {
    const looks=looksOf(gltf.scene);assert.deepEqual(looks.map(g=>g.id),["farbe"],"Mili: Aussehen");
    const colours=looks[0].options;
    assert.ok(colours.length>=6&&colours.every(o=>/^#[0-9a-f]{6}$/.test(o.swatch??"")),"Mili: Farben mit Farbfeld");
    assert.equal(new Set(colours.map(o=>String(o.maps?.["Tangerine jersey"]))).size,colours.length,"Mili: jede Farbe an eigener Stelle der Textur");
    // Ein Gesicht, eine Frisur, ein Kleid: je Material ein Netz, alle immer zu sehen.
    const meshes:string[]=[];gltf.scene.traverse(o=>{if(o instanceof T.Mesh)meshes.push((o.material as T.Material).name);});
    assert.equal(new Set(meshes).size,meshes.length,"Mili: je Material ein Netz");
    assert.deepEqual(meshes.filter(n=>/Skin \||Eyes|Bob|Waves|Ponytail|jersey/.test(n)).sort(),["Bob","Eyes (Foto)","Skin | warm rose (Foto)","Tangerine jersey"],"Mili: Gesicht, Bob und Kleid");
    const fig=riggedFigure(kit,"lab_mili",0,0xff0000,1.65),dressOf=(root:T.Object3D)=>{let found:T.Material|undefined;root.traverse(o=>{const m=(o as T.Mesh).material as T.Material|undefined;if(m?.name==="Tangerine jersey")found=m;});return found;};
    let hidden=false;fig.group.traverse(o=>{hidden||=(o as T.Mesh).isMesh&&!o.visible;});assert.ok(!hidden,"Mili: alle Netze zu sehen");
    assert.ok(dressOf(fig.group)&&dressOf(fig.group)!==dressOf(gltf.scene),"Mili: Aussehen ändert nur die Figur, nicht die geladene Datei");
    fig.dispose();
  }
}

function checkMiliSprings(id:string,kit:CharacterKit,scene:T.Object3D){
  const swing=(bone:T.Bone,rest:T.Quaternion)=>bone.quaternion.angleTo(rest);
  // Haut und Kleid hängen gleich an den Brustknochen (sonst wackelt nur der Stoff): jeder stark mitschwingende
  // Punkt des Stoffs wie die Haut darunter. Die Brust schwingt als Ganzes, statt sich zu verbiegen: im Umkreis von 4 cm
  // um die Brustspitze hängt die Haut fast ganz am Brustknochen. Haut ganz unter dem Kleid fehlt in der Datei: verglichen wird
  // der Stoff, der auf Haut liegt (bis 12,5 mm), nicht mit Haut weiter daneben.
  const pointsOf=(material:string,bone:string)=>{
    const points:{x:number;y:number;z:number;w:number}[]=[];
    scene.traverse(o=>{
      const mesh=o as T.SkinnedMesh;
      if(!mesh.isSkinnedMesh||(mesh.material as T.Material).name!==material)return;
      const joint=mesh.skeleton.bones.findIndex(b=>b.name===bone),p=mesh.geometry.attributes.position,si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight;
      for(let i=0;i<p.count;i++){let w=0;for(let k=0;k<4;k++)if(si.getComponent(i,k)===joint)w+=sw.getComponent(i,k);points.push({x:p.getX(i),y:p.getY(i),z:p.getZ(i),w});}
    });
    assert.ok(points.length,`${id}: ${material}`);return points;
  };
  for(const [side,sign] of [["L",1],["R",-1]] as const){
    const skin=pointsOf("Satin and skin","Breast"+side),apex=skin.filter(q=>sign*q.x>.03&&sign*q.x<.17&&q.y>1.15&&q.y<1.42).reduce((a,q)=>q.z>a.z?q:a);
    const mound=skin.filter(q=>Math.hypot(q.x-apex.x,q.y-apex.y,q.z-apex.z)<.04),loosest=Math.min(...mound.map(q=>q.w));
    assert.ok(mound.length>20&&loosest>=.9,`${id}: Brust ${side} schwingt als Ganzes (${mound.length} Punkte, mindestens ${loosest.toFixed(2)})`);
    for(const cloth of ["Tangerine jersey"]){
      let compared=0;
      for(const q of pointsOf(cloth,"Breast"+side)){
        if(q.w<=.5)continue;
        let near:typeof q|undefined,best=.0125**2;
        for(const s of skin){const d=(s.x-q.x)**2+(s.y-q.y)**2+(s.z-q.z)**2;if(d<best){best=d;near=s;}}
        if(!near)continue;compared++;
        assert.ok(Math.abs(q.w-near.w)<.25,`${id}: ${cloth} und Haut ${side} gleich am Brustknochen (${q.w.toFixed(2)} / ${near.w.toFixed(2)})`);
      }
      assert.ok(compared>250,`${id}: ${cloth} über der Brust ${side} verglichen (${compared} Punkte)`);
    }
  }
  const dress=pointsOf("Tangerine jersey","Hips");
  const rear=Math.min(...dress.filter(p=>p.y>.8&&p.y<1).map(p=>p.z));
  assert.ok(Math.abs(rear+.21)<.003,`${id}: Kontur des Kleids über der Hüfte`);
  const range=(reduce:boolean)=>{
    const media=(globalThis as {matchMedia?:unknown}).matchMedia;
    if(reduce)(globalThis as {matchMedia?:unknown}).matchMedia=(query:string)=>({matches:query.includes("reduce")});
    const fig=riggedFigure(kit,id,0,0xff0000,1.65);(globalThis as {matchMedia?:unknown}).matchMedia=media;
    const bones=["BreastL","BreastR"].map(name=>fig.group.getObjectByName(name) as T.Bone),rests=bones.map(b=>b.quaternion.clone());
    const out={idle:0,jog:[0,0],hips:[] as number[]};
    for(const state of ["idle","jog"] as const){
      fig.setLoop(state);
      for(let i=0;i<150;i++){
        fig.update(1/60);
        if(state==="jog")out.hips.push(fig.group.getObjectByName("Hips")!.position.y);
        if(i<60)continue;
        bones.forEach((b,k)=>{
          if(state==="jog")out.jog[k]=Math.max(out.jog[k],swing(b,rests[k]));
          else out.idle=Math.max(out.idle,swing(b,rests[k]));
        });
      }
    }
    fig.dispose();return out;
  };
  const live=range(false),still=range(true);
  // Beim Joggen schwingen die Brüste deutlich (vorn rund 2,5 cm und mehr), aber nie über den größten Ausschlag.
  for(const angle of live.jog)assert.ok(angle>.25&&angle<=BREAST_SPRING.maxAngle+1e-6,`${id}: Joggen bewegt die Brüste (${angle.toFixed(3)} rad)`);
  assert.ok(live.idle<.03,`${id}: im Stehen kaum Bewegung (${live.idle.toFixed(3)} rad)`);
  assert.deepEqual(still.jog,[0,0],`${id}: reduzierte Bewegung ohne Feder`);
  assert.deepEqual(still.hips,live.hips,`${id}: Körperanimation unabhängig von der Feder`);
}
for(const entry of CHARACTERS){
  const data=getFigure(entry.id),snapshot=JSON.stringify(data),built=buildFigure({...data.visual,height:.8},{useGeometryCache:false});
  const box=new T.Box3().setFromObject(built.root);
  assert.ok(Math.abs(box.getSize(new T.Vector3()).y-1.44)<1e-5,entry.id);
  assert.ok(Math.abs(box.min.y)<1e-5,`${entry.id}: Füße am Boden`);
  for(const part of data.visual.parts)assert.equal(built.parts.get(part.id)!.parent,part.parent&&part.parent!=="root"?built.parts.get(part.parent):built.root);
  const optimized=buildOptimizedFigure(data),optimizedBox=new T.Box3().setFromObject(optimized.root,true);
  assert.ok(optimizedBox.min.distanceTo(new T.Box3().setFromObject(built.root,true).min)<1e-5&&optimizedBox.max.distanceTo(new T.Box3().setFromObject(built.root,true).max)<1e-5,`${entry.id}: batching preserves silhouette`);
  assert.ok(optimized.root.userData.surfaceCount<optimized.root.userData.sourceMeshCount,entry.id);
  for(const part of data.visual.parts)assert.equal(optimized.parts.get(part.id)!.parent,part.parent&&part.parent!=="root"?optimized.parts.get(part.parent):optimized.root);
  console.log(`${entry.name}: ${optimized.root.userData.sourceMeshCount} → ${optimized.root.userData.surfaceCount} surfaces`);
  const opts={reducedMotion:false},player=createAnimationPlayer(built.parts,data.animations!,opts),optimizedPlayer=createAnimationPlayer(optimized.parts,data.animations!,opts);
  for(const [name,clip] of Object.entries(data.animations!)){
    for(const fraction of [0,.25,.5,.99,1.1]){
      player.reset();optimizedPlayer.reset();player.play(name,1000);optimizedPlayer.play(name,1000);
      // Disable the idle loop here so both independent players share the exact time origin.
      opts.reducedMotion=true;const time=1000+clip.duration*fraction*1000;player.update(time);optimizedPlayer.update(time);
      built.root.updateMatrixWorld(true);optimized.root.updateMatrixWorld(true);
      for(const [id,part] of built.parts){const actual=optimized.parts.get(id)!;assert.ok(part.matrixWorld.elements.every((v,i)=>Math.abs(v-actual.matrixWorld.elements[i])<1e-6),`${entry.id}: ${name}/${id} joint transform`);}
      const expected=new T.Box3().setFromObject(built.root,true),actual=new T.Box3().setFromObject(optimized.root,true);
      assert.ok(actual.min.distanceTo(expected.min)<1e-5&&actual.max.distanceTo(expected.max)<1e-5,`${entry.id}: ${name} animated silhouette`);
    }
  }
  opts.reducedMotion=false;
  for(const name of Object.keys(data.animations!)){player.reset();player.play(name);player.update(performance.now()+100);for(const part of built.parts.values())assert.ok([...part.position.toArray(),...part.rotation.toArray().slice(0,3),...part.scale.toArray()].every(v=>Number.isFinite(v as number)),`${entry.id}: ${name}`);}
  player.reset();opts.reducedMotion=true;player.update(performance.now()+5000);
  const still=built.root.position.clone();player.update(performance.now()+6000);assert.ok(still.equals(built.root.position));
  assert.equal(JSON.stringify(data),snapshot,"Animation darf Quelldaten nicht verändern");
  const walker=figureCharacter(new T.Group(),entry.id),standing=figureCharacter(new T.Group(),entry.id);
  const surfaces=(group:T.Group)=>{group.updateMatrixWorld(true);const matrices:number[][]=[];group.traverse(object=>{if(object instanceof T.Mesh)matrices.push([...object.matrixWorld.elements]);});return matrices;};
  for(let time=1000;time<=1400;time+=16){walker.pose(0,4.8,time,0,false,false);standing.pose(0,0,time,0,false,false);}
  const walkingSurfaces=surfaces(walker.group),stillSurfaces=surfaces(standing.group);
  assert.ok(walkingSurfaces.some((matrix,index)=>matrix.some((value,axis)=>Math.abs(value-stillSurfaces[index][axis])>.001)),`${entry.id}: locomotion moves rendered surfaces`);
  walker.pose(0,4.8,1500,0,false,true);const reducedSurfaces=surfaces(walker.group);
  walker.pose(0,4.8,1700,0,false,true);
  assert.deepEqual(surfaces(walker.group),reducedSurfaces,`${entry.id}: reduced motion freezes locomotion`);
  assert.equal(walker.group.userData.stride,0);
  for(const actor of [walker,standing])actor.group.traverse(object=>{if(object instanceof T.Mesh){object.geometry.dispose();object.material.dispose();}});
  optimized.root.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
  built.root.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
}
const base:FigureBase={baseId:"base",attachments:{rightHand:"hand"},visual:{palette:{shirt:"#000000"},parts:[{id:"body",shape:"group"},{id:"hand",shape:"group",parent:"body"},{id:"weapon",shape:"box",parent:"hand",size:1}]},animationProfileId:"rig"};
const variant:FigureVariant={cardId:"test",baseId:"base",palette:{shirt:"#ffffff"},patchParts:[{id:"@rightHand",pos:[1,2,3]}],removeParts:["weapon"],addParts:[{id:"glove",parent:"@rightHand",shape:"sph",size:.1}]};
const clip={duration:1,tracks:[]},resolved=resolveFigure(variant,{base},{rig:{animations:{attack:clip}}},{});
assert.deepEqual(resolved.visual.parts.find(p=>p.id==="hand")!.pos,[1,2,3]);
assert.equal(resolved.visual.parts.find(p=>p.id==="glove")!.parent,"hand");
assert.equal(resolved.visual.palette!.shirt,"#ffffff");assert.equal(resolved.visual.parts.some(p=>p.id==="weapon"),false);
assert.equal(base.visual.palette!.shirt,"#000000");assert.equal(resolved.animations!.attack,clip);
assert.throws(()=>resolveFigure({...variant,baseId:"missing"},{base},{},{}));
assert.throws(()=>validateFigure({cardId:"bad",visual:{parts:[{id:"a",shape:"group",parent:"b"},{id:"b",shape:"group",parent:"a"}]}}));
assert.throws(()=>validateFigure({cardId:"bad",visual:{parts:[]},animations:{bad:{duration:1,tracks:[{part:"missing",prop:"pos.x",keys:[[0,0],[1,1]]}]}}}));
// Gemeinsamer Satz (anims.glb): jeder Spielzustand genau einmal; Hintern zeigen
// sind Posen von Claude auf dem Quaternius-Skelett: umdrehen, vorbeugen mit Füßen am Boden, zurück nach vorn.
{
  const bytes=await readFile(new URL("../public/models/anims.glb",import.meta.url));
  const anims=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  assert.deepEqual(anims.animations.map(c=>c.name).sort(),[...RIGGED_LOOPS.map(a=>a.clip as string).filter(c=>c!=="hang"),...RIGGED_SHOTS.map(a=>a.clip as string).filter(c=>c!=="jump")].sort());
  const clip=anims.animations.find(c=>c.name==="taunt")!;
  assert.ok(Math.abs(clip.duration-2.8)<.01,"taunt: 2,8 s");
  for(const track of clip.tracks)assert.ok(anims.scene.getObjectByName(track.name.split(".")[0]),`taunt: ${track.name} trifft einen Knochen`);
  const mixer=new T.AnimationMixer(anims.scene);mixer.clipAction(clip).play();
  const pose=(t:number)=>{mixer.setTime(t);anims.scene.updateMatrixWorld(true);const p=(n:string)=>anims.scene.getObjectByName(n)!.getWorldPosition(new T.Vector3());return {turned:p("thigh_l").x<p("thigh_r").x,torso:p("spine_03").y-p("pelvis").y,feet:Math.max(p("foot_l").y,p("foot_r").y)};};
  const start=pose(0),bent=pose(1.3),end=pose(2.79);
  assert.ok(!start.turned&&bent.turned&&!end.turned,"taunt: umdrehen und zurück");
  assert.ok(bent.torso<start.torso*.6,"taunt: vorgebeugt");assert.ok(bent.feet<.2,"taunt: Füße am Boden");
}
await checkCombatAnimations();
await checkUnityCombatClips();
await checkCombatPilot();
await checkCombatPilot2();
await checkCombatPilot3();
await checkCombatPilot4();
await checkCombatPilot5();
await checkCombatPilot6();
await checkCombatPilot7();
await checkCombatPilot8();
await checkPilotThemes();
await checkMiliFight();
await checkCombatSolid();
console.log(`Figuren: ${CHARACTERS.length} Modelle, Hierarchien, Größen, Animationen und Varianten geprüft.`);

// Clips whose last keyframe is non-neutral still blend back without snapping.
const anchor=new T.Group(),parts=new Map([["root",anchor]]),transition=createAnimationPlayer(parts,{attack:{duration:1,tracks:[{part:"root",prop:"rot.x",keys:[[0,1],[1,1]]}]}});
transition.play("attack",0);transition.update(0);assert.equal(anchor.rotation.x,0);
transition.update(500);assert.equal(anchor.rotation.x,1);
transition.update(999);assert.ok(anchor.rotation.x<.01);
transition.update(1001);assert.equal(anchor.rotation.x,0);

import {readFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import sources from "../src/figures/data/approved-sources.json";
import assert from "node:assert/strict";
import * as T from "three";
import { CHARACTERS as ALL_CHARACTERS, CLASSIC_CHARACTERS as CHARACTERS, RIGGED_CHARACTERS, characterId, characterPortrait, isCharacterId, isRiggedCharacter } from "../shared/characters";
import { ADMIN_ONLY, BREAST_SPRING, FIGURE_SPECS, texturedModel, LAB_FIGURES, OWN_LOOPS, OWN_SHOTS, OWN_SHOWN, RIGGED_SPECS, breastSprings, isLabFigure, ownModel, riggedFigure, riggedIdFor, withStand, type CharacterKit, type LoopState, type OneShot } from "../src/three/riggedFigure";
import { ANIMATION_STYLES } from "../src/three/animationStyles";
import { RIGGED_LOOPS, RIGGED_SHOTS } from "../src/figures/riggedAnimations";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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
assert.equal(RIGGED_CHARACTERS.length,12);assert.equal(ALL_CHARACTERS.length,25);
assert.deepEqual(ALL_CHARACTERS.slice(0,13).map(c=>c.id),CHARACTERS.map(c=>c.id),"Klassische Figuren behalten ihre Reihenfolge (Standardfigur je Platz)");
assert.deepEqual(Object.keys(RIGGED_SPECS).sort(),RIGGED_CHARACTERS.map(c=>c.id).sort());
for(const entry of RIGGED_CHARACTERS){
  assert.match(entry.id,/^rig_[a-z_]+$/);assert.ok(isCharacterId(entry.id)&&isRiggedCharacter(entry.id));assert.ok(!isRiggedCharacter("alpha_morty_smith"));
  await access(new URL(`../public${characterPortrait(entry.id)}`,import.meta.url));
}
assert.equal(new Set(ALL_CHARACTERS.map(c=>c.name)).size,25,"Namen sind eindeutig");
// Gewählte animierte Figur bleibt; klassische Wahl bekommt in Skelett-Szenen einen Menschen je Farbplatz.
assert.equal(riggedIdFor("rig_bolt",3),"rig_bolt");assert.equal(riggedIdFor("alpha_morty_smith",1),"rig_amara");assert.equal(riggedIdFor(undefined,7),"rig_amara");

// Entwürfe (Wikinger Max von Claude): nur in der Galerie, weder wählbar noch in Unity; im Spiel ein Basismensch.
const figureJs=await readFile(new URL(`../unity/GoldenSchmidtUnity/Assets/GSG/Scripts/Runtime/Common/Figure.cs`,import.meta.url),"utf8");
for(const {id} of LAB_FIGURES){
  assert.match(id,/^lab_[a-z_]+$/);assert.ok(isLabFigure(id)&&!isCharacterId(id)&&!isRiggedCharacter(id),`${id}: nicht wählbar`);
  assert.equal(riggedIdFor(id,1),"rig_amara",`${id}: im Spiel ein Basismensch`);
  assert.ok(!figureJs.includes(id),`${id}: nicht in Unity`);
  await access(new URL(`../public/characters/lab/${id}.png`,import.meta.url));
  const spec=FIGURE_SPECS[id];assert.ok(spec.kind==="own"&&spec.file.startsWith("lab/"),`${id}: Dateien in models/lab/ (nicht vorgeladen)`);
}
assert.ok(!Object.keys(RIGGED_SPECS).some(isLabFigure));
// hot Mili (beide Fassungen) sehen nur Admins (Galerie filtert ADMIN_ONLY für Entwickler).
assert.deepEqual(ADMIN_ONLY,["lab_mili","lab_mili_codex"]);assert.ok(ADMIN_ONLY.every(isLabFigure));

// Dateien mit eigenen Materialien und Texturen (hot Mili, beide Fassungen). Node lädt keine Bilder, daher ohne Texturen geprüft.
const withoutTextures=(bytes:Buffer)=>{
  const size=bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,20+size).toString("utf8"));
  const strip=(o:Record<string,unknown>)=>{for(const key of Object.keys(o)){if(/Texture$/.test(key))delete o[key];else if(o[key]&&typeof o[key]==="object")strip(o[key] as Record<string,unknown>);}};
  delete json.images;delete json.textures;delete json.samplers;strip(json.materials);
  let text=JSON.stringify(json);while(text.length%4)text+=" ";
  const out=Buffer.concat([Buffer.alloc(20),Buffer.from(text),bytes.subarray(20+size)]);
  out.write("glTF",0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(text.length,12);out.write("JSON",16);
  return out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength);
};
async function checkDelivered(id:string,spec:{file:string;source:string;face?:Record<string,number>}){
  const bytes=await readFile(new URL(`../public/models/${spec.file}.glb`,import.meta.url));
  for(const file of ["CREDITS.md","RIG.md"])await access(new URL(`../${spec.source}/${file}`,import.meta.url));
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString("utf8")) as {images?:unknown[];asset:{copyright?:string}};
  assert.ok((json.images?.length??0)>0,`${id}: Texturen in der Datei`);assert.match(json.asset.copyright??"",/Elvaerwyn \(CC BY\)/,`${id}: Haar-Urheber in der Datei`);
  const gltf=await new GLTFLoader().parseAsync(withoutTextures(bytes),"");
  const own=texturedModel(gltf.scene,gltf.animations),clips=new Set(own.clips.map(c=>c.name));
  for(const clip of ["idle","walk","run","jump","punch","stand"])assert.ok(clips.has(clip),`${id}: Clip ${clip}`);
  const names=new Set<string>();gltf.scene.traverse(o=>{if(o instanceof T.Mesh)names.add((o.material as T.Material).name);});
  assert.ok(names.size>5&&![...names].some(n=>["fabric","hardware"].includes(n)),`${id}: eigene Materialien bleiben`);
  let triangles=0;gltf.scene.traverse(o=>{if(o instanceof T.Mesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  assert.ok(triangles<=45000,`${id}: ${triangles} Dreiecke (höchstens 45 000)`);
  // Brustbewegung steckt in den Clips (keine Feder zur Laufzeit), Gesicht lächelt über die Gesichtsformen.
  const fig=riggedFigure({own:{[spec.file]:own}} as unknown as CharacterKit,id,0,0xff0000,1.65);
  const box=()=>{fig.group.updateMatrixWorld(true);return new T.Box3().setFromObject(fig.group,true);},stand=box();
  assert.ok(Math.abs(stand.max.y-stand.min.y-1.65)<.01&&Math.abs(stand.min.y)<.01,`${id}: Größe und Bodenkontakt`);
  const at=(name:string)=>fig.group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
  assert.ok(at("ToesL").z>at("Hips").z,`${id}: Blick nach +Z`);assert.equal(breastSprings(fig.group),undefined);
  for(const [key,value] of Object.entries(spec.face??{})){let set=false;fig.group.traverse(o=>{const m=o as T.Mesh,i=m.morphTargetDictionary?.[key];if(i!==undefined){assert.equal(m.morphTargetInfluences![i],value);set=true;}});assert.ok(set,`${id}: Gesichtsform ${key}`);}
  const bust=fig.group.getObjectByName("BustL")!,rest=bust.quaternion.clone();fig.setLoop("jog");fig.update(.3);assert.ok(bust.quaternion.angleTo(rest)>.01,`${id}: Brust bewegt sich beim Laufen`);
  // Was fehlt (Luft, Absprung, Landung, Klettern …), steht.
  const standHip=(fig.setLoop("idle"),fig.update(1),at("Hips").y);
  for(const state of ["air","climb","hang"] as const){fig.setLoop(state);fig.update(.5);assert.ok(Math.abs(at("Hips").y-standHip)<.03&&Math.abs(box().min.y)<.03,`${id}: ${state} steht`);}
  for(const shot of ["jumpStart","land","taunt","cheer"] as const){fig.play(shot);fig.update(.3);assert.ok(Math.abs(at("Hips").y-standHip)<.03,`${id}: ${shot} steht`);fig.update(.5);}
  let top=0;fig.setLoop("idle");fig.update(1);fig.play("jump");for(let i=0;i<40;i++){fig.update(1/30);top=Math.max(top,at("Hips").y);}
  assert.ok(top>standHip+.1,`${id}: Sprung hebt die Hüfte`);
  fig.dispose();
}

// Eigene Modelle (Wikinger Max und Entwürfe): eigene Clips, jeder Spielzustand auf einem vorhandenen Clip, Sprungteile ohne Hüfthub.
const maxBones:string[]=[];
for(const [id,spec] of Object.entries(FIGURE_SPECS)){
  if(spec.kind!=="own")continue;
  if(spec.delivered){await checkDelivered(id,spec);continue;}
  const bytes=await readFile(new URL(`../public/models/${spec.file}.glb`,import.meta.url));
  // Eigene Materialien in der Datei (hot Mili von Claude, auf Codex' Körper) oder feste Farbpalette als Textur daneben.
  if(!spec.textured)await access(new URL(`../public/models/tex/${spec.file}.png`,import.meta.url));
  await access(new URL(`../${spec.source.replace(/ --[a-z-]+$/,"")}`,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(spec.textured?withoutTextures(bytes):bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  if(spec.textured){
    const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString("utf8")) as {images?:unknown[];asset:{copyright?:string}};
    assert.ok((json.images?.length??0)>0,`${id}: Texturen in der Datei`);
    assert.doesNotMatch(json.asset.copyright??"",/Elvaerwyn/,`${id}: ohne Codex' CC-BY-Haar`);
  }
  const clips=new Map(gltf.animations.map(c=>[c.name,c]));
  for(const clip of [...Object.values(OWN_LOOPS).map(l=>l.clip),...Object.entries(OWN_SHOTS).filter(([shot])=>shot!=="taunt").map(([,clip])=>clip),"idle","run","jump","punch"])assert.ok(clips.has(clip!),`${id}: Clip ${clip}`);
  // Hintern zeigen bringt nur der Stil Claude mit; mit den Clips des Modells (Codex) steht Max dafür. Milis eigene Clips sind Claudes.
  const claudeOwn=id==="lab_mili",breasts=id==="lab_mili";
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
  if(spec.textured)assert.ok(materials.size>5&&![...materials].some(n=>["fabric","hardware"].includes(n)),`${id}: eigene Materialien bleiben`);
  else assert.deepEqual([...materials].sort(),["fabric","hardware"],`${id}: Materialien`);
  // Handytauglich: höchstens 45 000 Dreiecke, mit jeder Frisur. Gemalte Texturen (Gesichter der Entwürfe) weich gefiltert, Farbpaletten scharf.
  let triangles=0;gltf.scene.traverse(o=>{if(o instanceof T.Mesh)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
  assert.ok(triangles<=45000,`${id}: ${triangles} Dreiecke (höchstens 45 000)`);
  if(!spec.textured){
    let painted=false;gltf.scene.traverse(o=>{painted||=o.userData.paintedTexture===true;});
    assert.equal(painted,id==="lab_max_claude"||id==="lab_max_q",`${id}: gemalte Textur`);
    const map=new T.Texture();ownModel(gltf.scene,gltf.animations,map);
    assert.equal(map.minFilter,painted?T.LinearMipmapLinearFilter:T.NearestFilter,`${id}: Texturfilter`);assert.equal(map.generateMipmaps,painted);
  }
  // Prototyp-Skelett: Bodenknochen als erstes Gelenk, drei Rückenknochen (Hals und Schultern am oberen), Daumen und Fingergruppe mit Gewichten.
  const skinned:T.SkinnedMesh[]=[];gltf.scene.traverse(o=>{if((o as T.SkinnedMesh).isSkinnedMesh)skinned.push(o as T.SkinnedMesh);});
  const joints=skinned[0].skeleton.bones,parentOf=(name:string)=>joints.find(b=>b.name===name)?.parent?.name;
  assert.equal(joints[0].name,"Root",`${id}: Bodenknochen zuerst`);assert.equal(joints.length,breasts?29:27,`${id}: ${breasts?29:27} Knochen`);
  // Entwürfe auf Max' Skelett: dieselben Knochen an denselben Eltern, damit seine Clips und Stile passen (sie binden per Name).
  // Mili: dasselbe Prototyp-Skelett plus zwei Brustknochen am oberen Rückenknochen (eigene Ruhelage, daher eigene Clips).
  const tree=joints.map(b=>`${b.name==="Root"?"-":parentOf(b.name)}>${b.name}`).sort();
  if(id==="rig_max")maxBones.push(...tree);else if(spec.skeleton)assert.deepEqual(tree,maxBones,`${id}: Skelett von Wikinger Max`);
  else if(breasts){assert.deepEqual(tree.filter(b=>!/>Breast[LR]$/.test(b)),maxBones,`${id}: Prototyp-Skelett`);for(const side of ["L","R"])assert.equal(parentOf("Breast"+side),"UpperChest");}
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
  const bareScale=fig.group.children[0].scale.x;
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

  // Frisuren (hot Mili von Claude): je eine Datei auf denselben Knochen, mit dem Körper höchstens 45 000 Dreiecke. Nur Kopf
  // und Wirbelsäule tragen das Haar (an Schultern und Brüsten flöge es beim Schlagen und Laufen ab); Größe wie ohne Haar.
  for(const [k,hairstyle] of (spec.hairstyles??[]).entries()){
    const hairBytes=await readFile(new URL(`../public/models/${spec.file}.hair_${hairstyle.id}.glb`,import.meta.url));
    const hairJson=JSON.parse(hairBytes.subarray(20,20+hairBytes.readUInt32LE(12)).toString("utf8")) as {images?:unknown[];materials:{alphaMode?:string}[];animations?:unknown[]};
    assert.ok((hairJson.images?.length??0)>0&&hairJson.materials.every(m=>m.alphaMode==="MASK"),`${id}/${hairstyle.id}: Haartexturen mit Alpha-Test`);
    assert.ok(!hairJson.animations?.length,`${id}/${hairstyle.id}: ohne eigene Clips`);
    const hair=(await new GLTFLoader().parseAsync(withoutTextures(hairBytes),"")).scene;
    let hairTriangles=0;const carriers=new Set<string>();
    hair.traverse(o=>{
      const mesh=o as T.SkinnedMesh;if(!mesh.isSkinnedMesh)return;
      const si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight;
      hairTriangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;
      for(let i=0;i<si.count;i++)for(let c=0;c<4;c++)if(sw.getComponent(i,c)>0)carriers.add(mesh.skeleton.bones[si.getComponent(i,c)].name);
    });
    assert.ok(triangles+hairTriangles<=45000,`${id}/${hairstyle.id}: ${triangles} + ${hairTriangles} Dreiecke mit Frisur (höchstens 45 000)`);
    assert.ok(carriers.has("Head")&&[...carriers].every(b=>/^(Head|Neck|UpperChest|Chest|Spine)$/.test(b)),`${id}/${hairstyle.id}: Haar an Kopf und Wirbelsäule (${[...carriers].join(", ")})`);
    // An der Figur: auf deren Knochen gebunden und außerhalb der Größe. Ohne Wahl die erste Frisur, eine nicht geladene ebenso.
    const model=kit.own[spec.file];model.hairs={...model.hairs,[hairstyle.id]:hair};
    const worn=riggedFigure(kit,id,0,0xff0000,1.65,undefined,hairstyle.id);
    assert.equal(worn.group.userData.hairstyle,hairstyle.id,`${id}/${hairstyle.id}: Frisur gewählt`);
    const figureBones=new Set<T.Object3D>(),hairMeshes:T.SkinnedMesh[]=[];
    worn.group.traverse(o=>{if((o as T.Bone).isBone)figureBones.add(o);if((o as T.SkinnedMesh).isSkinnedMesh&&o.userData.extra)hairMeshes.push(o as T.SkinnedMesh);});
    assert.ok(hairMeshes.length>0&&hairMeshes.every(m=>m.skeleton.bones.every(b=>figureBones.has(b))),`${id}/${hairstyle.id}: Haar auf den Knochen der Figur`);
    assert.ok(Math.abs(worn.group.children[0].scale.x-bareScale)<1e-9,`${id}/${hairstyle.id}: gleiche Größe wie ohne Haar`);
    worn.setLoop("jog");worn.update(.4);worn.play("punch");worn.update(.3);worn.dispose();
    if(k===0){
      for(const asked of [undefined,spec.hairstyles!.at(-1)!.id]){const first=riggedFigure(kit,id,0,0xff0000,1.65,undefined,asked);assert.equal(first.group.userData.hairstyle,hairstyle.id,`${id}: erste Frisur ohne Wahl oder ungeladen`);first.dispose();}
    }
  }
  if(spec.hairstyles)kit.own[spec.file].hairs=undefined;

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
  const range=(reduce:boolean)=>{
    const media=(globalThis as {matchMedia?:unknown}).matchMedia;
    if(reduce)(globalThis as {matchMedia?:unknown}).matchMedia=(query:string)=>({matches:query.includes("reduce")});
    const fig=riggedFigure(kit,"lab_mili",0,0xff0000,1.65);(globalThis as {matchMedia?:unknown}).matchMedia=media;
    const bones=["BreastL","BreastR"].map(name=>fig.group.getObjectByName(name) as T.Bone),rests=bones.map(b=>b.quaternion.clone());
    const out={idle:0,jog:0,hips:[] as number[]};
    for(const state of ["idle","jog"] as const){fig.setLoop(state);for(let i=0;i<150;i++){fig.update(1/60);if(i>=60)out[state]=Math.max(out[state],...bones.map((b,k)=>swing(b,rests[k])));if(state==="jog")out.hips.push(fig.group.getObjectByName("Hips")!.position.y);}}
    fig.dispose();return out;
  };
  const live=range(false),still=range(true);
  assert.ok(live.jog>.12&&live.jog<=BREAST_SPRING.maxAngle+1e-6,`Mili: Joggen bewegt die Brüste (${live.jog.toFixed(3)} rad)`);
  assert.ok(live.idle<.03,`Mili: im Stehen kaum Bewegung (${live.idle.toFixed(3)} rad)`);
  assert.equal(still.jog,0,"Mili: reduzierte Bewegung ohne Feder");assert.deepEqual(still.hips,live.hips,"Mili: Körperanimation unabhängig von der Feder");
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
// Gemeinsamer Satz (anims.glb, auch Bolt und Glubschi): jeder Spielzustand genau einmal; Hintern zeigen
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
console.log(`Figuren: ${CHARACTERS.length} Modelle, Hierarchien, Größen, Animationen und Varianten geprüft.`);

// Clips whose last keyframe is non-neutral still blend back without snapping.
const anchor=new T.Group(),parts=new Map([["root",anchor]]),transition=createAnimationPlayer(parts,{attack:{duration:1,tracks:[{part:"root",prop:"rot.x",keys:[[0,1],[1,1]]}]}});
transition.play("attack",0);transition.update(0);assert.equal(anchor.rotation.x,0);
transition.update(500);assert.equal(anchor.rotation.x,1);
transition.update(999);assert.ok(anchor.rotation.x<.01);
transition.update(1001);assert.equal(anchor.rotation.x,0);

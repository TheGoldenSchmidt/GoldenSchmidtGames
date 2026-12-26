import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { sourceOf } from "./assets/build-unity-sonnenschmied.mjs";
import { ownLoopClip, ownShotClip, ownShown, riggedFigure, texturedModel, type CharacterKit } from "../src/three/riggedFigure";

export async function checkSonnenschmied(id: "rig_sonnenschmied", file: string) {
  const bytes = await readFile(new URL(`../public/models/${file}.glb`, import.meta.url));
  const unity = await readFile(new URL(`../unity/GoldenSchmidtUnity/Assets/GSG/Models/${file}.glb`, import.meta.url));
  const loader = new GLTFLoader();
  // Node has no image decoder. The phone test exercises the embedded PNG in Chromium.
  loader.register(() => ({ name: "testTexture", loadTexture: async () => new T.Texture() }));
  const gltf = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength), "");
  const fightBytes = await readFile(new URL("../unity/GoldenSchmidtUnity/Assets/GSG/Models/max_fight.glb", import.meta.url));
  const fight = await loader.parseAsync(fightBytes.buffer.slice(fightBytes.byteOffset,fightBytes.byteOffset+fightBytes.byteLength), "");
  const path = (node: T.Object3D | undefined): string => node?.parent ? path(node.parent) + "/" + node.name : "";
  for (const clip of fight.animations) for (const track of clip.tracks) {
    const bone = track.name.split(".")[0], target = gltf.scene.getObjectByName(bone);
    assert.ok(target, `${clip.name}: Kampfspur für ${bone}`);
    assert.equal(path(target), path(fight.scene.getObjectByName(bone)));
  }
  // Unity imports the same figure with fewer, merged meshes: made from this very file, with the same skeleton, rest pose and clips.
  const mobile = await loader.parseAsync(unity.buffer.slice(unity.byteOffset,unity.byteOffset+unity.byteLength), "");
  assert.equal(mobile.parser.json.asset.extras.source, sourceOf(bytes), "Unity-Sonnenschmied veraltet: node scripts/assets/build-unity-sonnenschmied.mjs");
  const bones = (scene: T.Object3D) => { const found: [string, number[]][] = []; scene.traverse(o => { if ((o as T.Bone).isBone) found.push([path(o), [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()]]); }); return found; };
  assert.ok(bones(gltf.scene).length > 20); assert.deepEqual(bones(mobile.scene), bones(gltf.scene), "gleiches Skelett in Ruhelage");
  const clips = (set: T.AnimationClip[]) => set.map(c => [c.name, c.duration, c.tracks.map(t => [t.name, Array.from(t.times), Array.from(t.values)])]);
  assert.deepEqual(clips(mobile.animations), clips(gltf.animations), "gleiche Bewegungen");
  const doc = gltf.parser.json;
  assert.equal(doc.images.length, 2);
  assert.ok(doc.images.every((im:{bufferView:number})=>Number.isInteger(im.bufferView)));
  assert.equal(doc.images[0].mimeType, "image/png");
  assert.ok(Number.isInteger(doc.images[0].bufferView));
  const face = gltf.scene.getObjectByName("Face") as T.SkinnedMesh;
  assert.deepEqual(Object.keys(face.morphTargetDictionary!), ["Blink_L","Blink_R","Smile_L","Smile_R","JawOpen"]);
  assert.equal(face.skeleton.bones.length,31);
  const expected = ["air","cheer","dance","dash","hit","idle","jump","jumpStart","land","present","punch","push","run","walk"];
  assert.deepEqual(gltf.animations.map(c=>c.name).sort(), expected);
  const { loops, shots } = ownShown(id);
  assert.deepEqual([...loops.map(s => ownLoopClip(id, s)), ...shots.map(s => ownShotClip(id, s))].sort(), expected);
  for (const clip of gltf.animations) {
    assert.ok(clip.validate(), clip.name);
    assert.equal(new Set(clip.tracks.map(t=>t.name)).size, clip.tracks.length, clip.name);
    if (clip.name !== "dance" && clip.name !== "push") continue;
    for (const track of clip.tracks) {
      const count = track.getValueSize();
      assert.deepEqual(track.values.slice(0, count), track.values.slice(-count), clip.name + ": " + track.name);
    }
  }
  let triangles=0;
  gltf.scene.traverse(o=>{
    if (!(o instanceof T.Mesh)) return;
    triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
    if (!(o instanceof T.SkinnedMesh)) return;
    const w=o.geometry.attributes.skinWeight;
    for(let i=0;i<w.count;i++)assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
  });
  assert.ok(triangles<=45000,`${triangles} Dreiecke`);
  const model = texturedModel(gltf.scene, gltf.animations);
  const kit={own:{[file]:model}} as unknown as CharacterKit;
  const fig=riggedFigure(kit,id,0,0xff0000,1.65);
  assert.equal(fig.group.userData.characterId,id);
  const skins = new Set<T.Skeleton>();
  fig.group.traverse(o => { if (o instanceof T.SkinnedMesh) skins.add(o.skeleton); });
  assert.equal(skins.size, 1, "Alle Teile teilen die Knochen-Textur dieser Instanz");
  fig.group.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(fig.group,true);
  assert.ok(Math.abs(bounds.min.y)<.01 && Math.abs(bounds.max.y-1.65)<.01, `Standbereich ${bounds.min.y} bis ${bounds.max.y}`);
  const cube=fig.group.getObjectByName("SunCube")!, head=fig.group.getObjectByName("Head")!;
  const height=()=>head.getWorldPosition(new T.Vector3()).y;
  const stand=height();
  fig.play("jump");
  let high=stand;
  for(let i=0;i<45;i++){fig.update(1/30);high=Math.max(high,height());}
  assert.ok(high>stand+.10);
  fig.play("present");for(let i=0;i<36;i++)fig.update(1/30);
  assert.ok(cube.scale.x>.95);
  assert.ok((fig.group.getObjectByName("Face") as T.Mesh).morphTargetInfluences![2]>.9);
  fig.stopShot();fig.setLoop("jog");for(let i=0;i<30;i++)fig.update(1/30);
  assert.ok(cube.scale.length()<.001,"Würfel nach Abbruch ausgeblendet");
  const arms = fig.group.getObjectByName("CastGold") as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  assert.ok(arms.material.metalness > .6);
  const fist = arms.morphTargetDictionary!.Fist_R;
  const hand = fig.group.getObjectByName("HandR")!;
  fig.play("punch");
  fig.update(.126);
  const windup = hand.getWorldPosition(new T.Vector3());
  // The stride lands at 166 ms, after the 160 ms crossfade out of the run.
  fig.update(.040);
  const feet = ["FootR", "FootL"].map(name => fig.group.getObjectByName(name)!);
  const planted = feet.map(foot => foot.getWorldPosition(new T.Vector3()));
  for (let ms = 167; ms <= 324; ms++) {
    fig.update(.001);
    for (const [index, foot] of feet.entries()) {
      const slip = foot.getWorldPosition(new T.Vector3()).distanceTo(planted[index]);
      assert.ok(slip < .01, `${foot.name} bei ${ms} ms um ${slip} m verschoben`);
    }
    if (ms === 210) {
      assert.ok(hand.getWorldPosition(new T.Vector3()).z > windup.z + .45, "Die Faust streckt sich nach vorn");
      assert.ok(arms.morphTargetInfluences![fist] > .95, "Faust beim Streckpunkt geschlossen");
    }
  }
  assert.equal(fig.group.userData.animation, "punch");
  assert.ok(cube.scale.length() < .001, "Würfel beim Schlag ausgeblendet");
  fig.update(.29);
  fig.update(.2);
  assert.equal(fig.group.userData.animation, "jog");
  assert.ok(arms.morphTargetInfluences![fist] < .01, "Hand im Lauf wieder geöffnet");
  const at = (name:string) => fig.group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
  fig.setLoop("push");
  fig.update(.24);
  assert.ok(at("HandL").z > .55 && at("HandR").z > .55, "Beide Arme stemmen sich nach vorn");
  const plantedPush = feet.map(foot => foot.getWorldPosition(new T.Vector3()));
  for (let i=0; i<40; i++) {
    fig.update(.02);
    for (const [j, foot] of feet.entries()) assert.ok(at(foot.name).distanceTo(plantedPush[j]) < .01, "Stemmen mit festem Stand");
  }
  fig.setLoop("dance");
  fig.update(.17);
  assert.ok(at("FingersL").distanceTo(at("FingersR")) < .11, "Die Faust trifft den Handteller");
  fig.update(.83);
  assert.ok(at("FingersL").x - at("FingersR").x > .6 * fig.height, "Beide Arme schwingen auseinander");
  fig.play("cheer");
  fig.update(.38);
  assert.ok(at("HandR").y > height() + .23 && arms.morphTargetInfluences![fist] > .95);
  assert.ok((fig.group.getObjectByName("Face") as T.Mesh).morphTargetInfluences![2] > .9);
  assert.ok(cube.scale.length() < .001, "Jubel ohne Würfel");
  fig.update(1.05);
  assert.equal(fig.group.userData.animation, "dance");
  fig.play("hit");
  fig.update(.17);
  assert.ok(height() < stand - .08 && at("HandL").y > height() - .14, "Abfangen hinter dem Unterarm");
  fig.play("dash");
  fig.update(.24);
  assert.ok(at("HandL").z - at("HandR").z > .85, "Die Arme beim Vorstoß gegengleich ausstrecken");
  fig.stopShot();
  fig.setLoop("idle");
  fig.update(.4);
  assert.ok(arms.morphTargetInfluences![fist] < .01 && cube.scale.length() < .001);
  assert.ok((fig.group.getObjectByName("Face") as T.Mesh).morphTargetInfluences![2] < .01);
  fig.dispose();
}

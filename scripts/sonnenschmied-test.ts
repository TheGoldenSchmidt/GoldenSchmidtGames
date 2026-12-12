import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { riggedFigure, withStand, type CharacterKit } from "../src/three/riggedFigure";

export async function checkSonnenschmied(id: string, file: string) {
  const bytes = await readFile(new URL(`../public/models/${file}.glb`, import.meta.url));
  const unity = await readFile(new URL(`../unity/GoldenSchmidtUnity/Assets/GSG/Models/${file}.glb`, import.meta.url));
  assert.ok(bytes.equals(unity), "Unity importiert die identische portable GLB");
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
  const doc = gltf.parser.json;
  assert.equal(doc.images.length, 2);
  assert.ok(doc.images.every((im:{bufferView:number})=>Number.isInteger(im.bufferView)));
  assert.equal(doc.images[0].mimeType, "image/png");
  assert.ok(Number.isInteger(doc.images[0].bufferView));
  const face = gltf.scene.getObjectByName("Face") as T.SkinnedMesh;
  assert.deepEqual(Object.keys(face.morphTargetDictionary!), ["Blink_L","Blink_R","Smile_L","Smile_R","JawOpen"]);
  assert.equal(face.skeleton.bones.length,31);
  assert.deepEqual(gltf.animations.map(c=>c.name).sort(), ["air","idle","jump","jumpStart","land","present","punch","run","walk"]);
  let triangles=0;
  gltf.scene.traverse(o=>{
    if (!(o instanceof T.Mesh)) return;
    triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
    if (!(o instanceof T.SkinnedMesh)) return;
    const w=o.geometry.attributes.skinWeight;
    for(let i=0;i<w.count;i++)assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
  });
  assert.ok(triangles<=45000,`${triangles} Dreiecke`);
  const model={scene:gltf.scene,clips:withStand(gltf.animations),materials:{}};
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
  fig.dispose();
}

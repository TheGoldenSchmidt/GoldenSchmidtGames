import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import groups from "../src/figures/combatAnimations.json";
import { combatFile } from "../src/three/animationStyles";
import { RIGGED_SPECS, type FigureId } from "../src/three/riggedFigure";

async function load(file: string) {
  const data = await readFile(new URL(`../public/models/${file}`, import.meta.url));
  return new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, "");
}

export async function checkCombatAnimations() {
  const names = Object.values(groups).flatMap(Object.keys);
  assert.equal(new Set(names).size, names.length);
  for (const id of Object.keys(RIGGED_SPECS) as FigureId[]) assert.ok(combatFile(id), id);
  assert.equal(combatFile("lab_mili"), undefined);
  assert.equal(combatFile("lab_mili_codex"), undefined);
  assert.equal(combatFile("rig_sonnenschmied"), combatFile("rig_max"));

  for (const id of ["rig_max", "rig_mc_goldie"] as const) {
    const max = id === "rig_max";
    const { scene } = await load(max ? "max_hornhelm.glb" : "anims.glb");
    const pack = await load(combatFile(id)!);
    pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
    assert.deepEqual(pack.animations.map(c => c.name), names);
    // Unity addresses animation targets by path, not only by the leaf name.
    const path: string[] = [];
    let node = pack.scene.getObjectByName(max ? "Hips" : "pelvis");
    while (node && node !== pack.scene) { path.unshift(node.name); node = node.parent ?? undefined; }
    assert.deepEqual(path, max ? ["max_hornhelm", "Node-1", "Max_Rig", "Root", "Hips"] : ["", "root", "pelvis"]);
    const mixer = new T.AnimationMixer(scene);
    for (const clip of pack.animations) {
      assert.ok(clip.validate() && clip.duration > 0, clip.name);
      const tracks = new Set<string>();
      for (const track of clip.tracks) {
        const bone = track.name.split(".")[0];
        assert.ok(!tracks.has(track.name) && scene.getObjectByName(bone) && pack.scene.getObjectByName(bone), `${id} / ${clip.name} / ${track.name}`);
        assert.ok(track.values.every(Number.isFinite));
        tracks.add(track.name);
      }
    }

    const at = (name: string, time: number) => {
      mixer.stopAllAction();
      const clip = pack.animations.find(c => c.name === name)!;
      const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play(); mixer.setTime(time);
      const pos = (own: string, base: string) => scene.getObjectByName(max ? own : base)!.getWorldPosition(new T.Vector3());
      return { support: pos("FootL", "foot_l"), foot: pos("FootR", "foot_r"), hand: pos("HandR", "hand_r"),
        other: pos("HandL", "hand_l"), head: pos("Head", "Head") };
    };
    const rest = at("fightIdle", 0), high = at("blockHigh", 0), low = at("blockLow", 0);
    for (const hand of [high.hand, high.other]) {
      assert.ok(hand.y > high.head.y - .04 && hand.z > high.head.z + .15, "Beide Hände vor dem Kopf");
    }
    assert.ok(low.head.y < high.head.y - .2 && low.hand.y < high.hand.y - .25, "Tiefer Block");
    const heights: number[] = [];
    for (const name of ["kickLow", "kickFront", "kickHigh"]) {
      const duration = pack.animations.find(c => c.name === name)!.duration;
      const hit = at(name, duration * .56);
      assert.ok(hit.foot.z > .7, name);
      heights.push(hit.foot.y);
      for (let frame = 0; frame <= 30; frame++) {
        const pose = at(name, duration * frame / 30);
        assert.ok(pose.support.distanceTo(rest.support) < .003, `${id} / ${name} Standfuß`);
        if (frame === 30) assert.ok(pose.foot.distanceTo(rest.foot) < .003, "Zurück in Kampfhaltung");
      }
    }
    assert.ok(heights[0] + .3 < heights[1] && heights[1] + .4 < heights[2], "Drei verschiedene Kickhöhen");
    assert.ok(at("jumpKick", .47).support.y > .7);
    assert.ok(at("superPunch", .62).hand.z > rest.hand.z + .45);
    assert.ok(at("uppercut", .36).hand.y > rest.head.y + .1);
    assert.ok(at("sunQuake", 1.02).hand.y - at("sunQuake", 1.51).hand.y > 1.3);
    const drop = at("stomp", .5), impact = at("stompLand", 0);
    assert.ok(drop.foot.distanceTo(impact.foot) < .003 && drop.hand.distanceTo(impact.hand) < .003);
  }
  console.log(`Kampfanimationen: ${names.length} Clips je Skelett, Bindungen und Posen geprüft.`);
}

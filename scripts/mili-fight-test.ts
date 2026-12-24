/**
 * The Hot Mili's fight pack (public/models/lab/mili.fight.glb, src/figures/combatPilotMili.json): every
 * fight clip of the games on her own skeleton with the same lengths and marks, so her moves look different
 * and hit alike; her own stance, blows and specials; bindings, transition poses, floor, reach at the contact.
 * Run alone with `npx tsx scripts/mili-fight-test.ts`; party-characters-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import * as T from "three";
import catalog from "../src/figures/combatPilotMili.json";
import { MILI_PACK, combatFile } from "../src/three/animationStyles";
import { pilotFile } from "../src/three/combatPilot";
import { items, moves } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/FightMotion.json";
import { clips as SHARED } from "../unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/CombatClips.json";
import { checkBindings, checkMarks, glb, nodeNames } from "./combat-pilot5-test";
import { nodeClip, nodeFigure } from "./figure-kit";

interface Mark { ms: number; phase: number }
const ENTRIES = catalog.clips as unknown as { id: string; name: string; ms: number; loop: boolean; start: string; end: string; category: string; limb?: string; old: null; markers: Record<string, Mark | Mark[]>; chain?: { in: Mark; out: Mark } }[];
const OWN = ["fightIdle", "charge", "cheer", "punch", "cross", "hook", "uppercut", "kickFront", "roundhouseKick", "shoulder", "superPunch", "sunPulse"];
const FRAME = 1 / catalog.fps, FLOOR = .02;
const first = (m?: Mark | Mark[]) => Array.isArray(m) ? m[0] : m;

export async function checkMiliFight() {
  assert.equal(combatFile("lab_mili"), undefined); assert.equal(pilotFile("lab_mili", 7), MILI_PACK);
  // The target of her combos reacts with the clips of stage 5, on its own skeleton.
  assert.equal(pilotFile("rig_jonas", 7), "lab/combat-pilot5.kit.glb");
  await access(new URL("../scripts/assets/build-mili-fight.mjs", import.meta.url));
  assert.deepEqual(ENTRIES.map(e => e.id), OWN);
  checkMarks(ENTRIES as never, catalog.categories);
  assert.equal(new Set(ENTRIES.map(e => e.name)).size, ENTRIES.length);

  const pack = await glb(MILI_PACK), clips = new Map(pack.animations.map(c => [c.name, c]));
  pack.scene.traverse(node => assert.ok(!(node as T.Mesh).isMesh, "Nur Animationen laden"));
  assert.equal(clips.size, pack.animations.length);
  checkBindings(MILI_PACK, pack.animations, new Map([["lab/mili.glb", await nodeNames("lab/mili.glb")]]));
  // Whatever Super Schulterkampf asks for is there; running and hanging in the air come from her own file.
  const source = await readFile(new URL("../src/matches/games/fightMotion.ts", import.meta.url), "utf8") + await readFile(new URL("../src/matches/games/fightWorld.ts", import.meta.url), "utf8");
  const played = new Set([...moves, ...items].map(m => m.clip).concat(Array.from(source.matchAll(/clip: "(\w+)"/g), m => m[1]))), base = (await glb("lab/mili.glb")).animations.map(c => c.name);
  assert.ok(played.size > 40);
  for (const id of played) assert.ok(clips.has(id) || base.includes(id) || ["jog", "sprint"].includes(id), `Spielclip ${id}`);
  // Only the look differs: length, contact and chain points are those of the shared set.
  for (const s of SHARED as { id: string; ms: number; peak?: number; linkIn?: number; linkOut?: number }[]) {
    const clip = clips.get(s.id);
    assert.ok(clip && Math.abs(clip.duration * 1000 - s.ms) <= 1, `${s.id}: Dauer wie bei allen`);
    const own = ENTRIES.find(e => e.id === s.id);
    if (!own) continue;
    if (s.peak !== undefined) assert.ok(Math.abs(first(own.markers.contact)!.phase - s.peak) < .001, `${s.id}: Kontakt wie bei allen`);
    if (s.linkIn !== undefined) assert.ok(Math.abs(own.chain!.in.phase - s.linkIn) < .001 && Math.abs(own.chain!.out.phase - s.linkOut!) < .001, `${s.id}: Kettenpunkte wie bei allen`);
  }

  const fig = await nodeFigure("lab_mili"), at = (name: string) => fig.group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
  const JOINTS = ["HandL", "HandR", "FootL", "FootR", "Head", "Hips"];
  const play = async (id: string) => {
    const clip = await nodeClip(MILI_PACK, id, "lab_mili");
    fig.preview(clip);
    return Array.from({ length: Math.round(clip.duration / FRAME) + 1 }, (_, f) => {
      fig.pose(0, Math.min(f * FRAME, clip.duration - 1e-4) / clip.duration); fig.group.updateMatrixWorld(true);
      return Object.fromEntries(JOINTS.map(j => [j, at(j)])) as Record<string, T.Vector3>;
    });
  };
  type Pose = Awaited<ReturnType<typeof play>>[number];
  const guard = (await play("fightIdle"))[0], height = guard.Head.y, poses: Record<string, Pose> = { GUARD: guard };
  const gap = (a: Pose, b: Pose) => Math.max(...JOINTS.map(j => a[j].distanceTo(b[j]))) / height;
  const strike: Record<string, string> = { armL: "HandL", armR: "HandR", legR: "FootR" };
  for (const e of ENTRIES) {
    const frames = await play(e.id);
    for (const [name, pose] of [[e.start, frames[0]], [e.end, frames.at(-1)!]] as const) assert.ok(gap(pose, poses[name] ??= pose) < .012, `${e.id}: ${name} ${gap(pose, poses[name]).toFixed(3)}`);
    for (const [f, p] of frames.entries()) assert.ok(Math.min(p.FootL.y, p.FootR.y) > Math.min(guard.FootL.y, guard.FootR.y) - FLOOR, `${e.id}: Bild ${f} unter dem Boden`);
    const contact = first(e.markers.contact), limb = strike[e.limb ?? ""];
    if (!contact || !limb) continue;
    // The blow is out at the contact: forward for a thrust, up for the uppercut.
    const hit = Math.round(contact.ms / 1000 / FRAME), axis = e.id === "uppercut" ? "y" : "z", way = frames.map(p => p[limb][axis] - p.Hips[axis]), most = Math.max(...way);
    if (process.env.PILOT_DEBUG) console.log(e.id, limb, "Kontakt", hit, "weiteste", way.indexOf(most), (way[hit] / height).toFixed(2), (most / height).toFixed(2));
    assert.ok(way.indexOf(most) >= hit - 1 && way.indexOf(most) <= hit + 2 && way[hit] > .85 * most, `${e.id}: ausgestreckt beim Kontakt`);
  }
  // Her own set, not the shared one with another stance: every own clip is hers alone.
  const max = new Map((await glb("lab/combat-pilot5.max.glb")).animations.map(c => [c.name, c]));
  const turns = (clip: T.AnimationClip, bone: string) => { const t = clip.tracks.find(t => t.name === `${bone}.quaternion`)!, q = new T.Quaternion(); return Array.from(t.times, (_, i) => q.fromArray(t.values, i * 4).clone()); };
  const far = (a: T.Quaternion[], b: T.Quaternion[]) => Math.max(...a.map((q, i) => q.angleTo(b[Math.min(b.length - 1, Math.round(i / a.length * b.length))]))) * 180 / Math.PI;
  for (const e of ENTRIES) {
    const shared = max.get(e.id);
    if (shared) assert.ok(far(turns(clips.get(e.id)!, "Chest"), turns(shared, "Chest")) + far(turns(clips.get(e.id)!, "Hips"), turns(shared, "Hips")) > 15, `${e.id}: eigene Bewegung`);
  }
  // The wheel turns all the way round.
  const before = new T.Vector3(0, 0, 1), now = new T.Vector3(); let angle = 0;
  for (const [i, q] of turns(clips.get("roundhouseKick")!, "Hips").entries()) {
    now.set(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    if (i) angle += Math.atan2(before.z * now.x - before.x * now.z, before.dot(now)) * 180 / Math.PI;
    before.copy(now);
  }
  assert.ok(Math.abs(angle) > 300, `Flammenrad: ganze Drehung (${angle.toFixed(0)}°)`);
  console.log(`The Hot Mili: ${pack.animations.length} Kampfclips auf ihrem Skelett, ${ENTRIES.length} eigene; Dauer, Kontakt und Kettenpunkte wie bei allen, Bindungen, Übergangsposen, Boden und Streckung geprüft.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkMiliFight();

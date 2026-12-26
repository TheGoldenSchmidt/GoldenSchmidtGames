import * as T from "three";
import { FATALITIES, FIGURE_FACTION, GK, isThrow, isUlti, type FatalityId, type Kombatant } from "../../../shared/matches/goldenKombat";
import { FIGURE_SPECS, loadCharacterKit, playedIdFor, riggedFigure, type CharacterKit, type FigureId } from "../../three/riggedFigure";
import { loadClips } from "../../three/animationStyles";
import { fightPack, loadFightClips } from "../../three/fightPacks";
import { FINISHERS, isStaged, loserWay, stiffens } from "../../three/finishScene";
import { createShield, type KombatShield } from "../../three/kombatShield";
import { createBurst, createLiveSpecial, type LiveSpecial } from "../../three/liveSpecial";
import { createUltiEffects, type UltiEffects } from "../../three/ultiEffects";
import { createMiliFire, createMiliShots, isFireClip, lightPool, type FireClip, type LiveBody, type LiveShot, type MiliFire } from "../../three/miliFight";
import { PLAYER_COLORS } from "../../three/sceneKit";
import type { MatchWorldFactory } from "../client";
import { render, type KombatPicture } from "./goldenKombat";
import { createFinish, createStagedFinish, type Finish, type StagedFinish } from "./kombatFinish";
import { hitClassOf } from "./hitFeedback";
import { CLIPS, MOTIONS, STAND_IN, gripPlace, kombatPose, newMemory, phaseOf, stopPose, type KombatMemory, type KombatPose } from "./kombatMotion";
import { ACT_OF, bareHit, LIVE_SPECIALS, sameHit, sunk, trackSpecials, type LiveId } from "./kombatSpecials";
import { renderScale } from "../../lib/energy";
import { pacedFrames } from "../../pacedFrames";

/**
 * Golden Kombat's fighters in 3D for the web view: one transparent pass between the arena and the canvas effects
 * (as fightWorld.ts), posed from the rules' state by kombatMotion.ts. The Flammenteufel bring their fire along
 * (miliFight.ts); a block raises the faction's shield (kombatShield.ts); the special attacks of the Garde and the
 * Schattenklan carry the effects of the pilot (kombatSpecials.ts, liveSpecial.ts); the ultis are moved by kombatUlti.ts and
 * dressed by ultiEffects.ts; the fatalities come from kombatFinish.ts. On any error the canvas figures take over.
 */
/** Height of the figures (m), as tall as their hit boxes; the camera looks down on them a little. */
const HEIGHT = 1.72, PITCH = 6 * Math.PI / 180, SIDE = 1.24, STRAIGHT = Math.PI / 2, TURN = 15.7;

/** Eases every change of clip: the bones start from the pose last shown. */
function blender(group: T.Object3D, clips: Iterable<T.AnimationClip>) {
  const names = new Set<string>(), bones: { o: T.Object3D; q: T.Quaternion; p: T.Vector3; fromQ: T.Quaternion; fromP: T.Vector3 }[] = [], q = new T.Quaternion();
  for (const c of clips) for (const t of c.tracks) names.add(t.name.slice(0, t.name.lastIndexOf(".")));
  group.traverse(o => { if (names.has(o.name)) bones.push({ o, q: o.quaternion.clone(), p: o.position.clone(), fromQ: o.quaternion.clone(), fromP: o.position.clone() }); });
  let left = 0, all = 0;
  return {
    begin(ms: number) { left = all = ms / 1000; for (const b of bones) { b.fromQ.copy(b.q); b.fromP.copy(b.p); } },
    apply(dt: number) {
      left = Math.max(0, left - dt); const u = all ? 1 - left / all : 1, w = u * u * (3 - 2 * u);
      for (const b of bones) { if (w < 1) { b.o.quaternion.copy(q.copy(b.fromQ).slerp(b.o.quaternion, w)); b.o.position.lerpVectors(b.fromP, b.o.position, w); } b.q.copy(b.o.quaternion); b.p.copy(b.o.position); }
    }
  };
}
interface Actor {
  id: string; figure: FigureId; model: ReturnType<typeof riggedFigure>; clips: Map<string, T.AnimationClip>; blend: ReturnType<typeof blender>; head?: T.Object3D; hips?: T.Object3D;
  clip?: string; key?: string; memory?: KombatMemory; yaw: number; stop?: { seq: number; pose: KombatPose };
  /** Where a throw let go of it, against its place in the rules; fades. */
  off: { x: number; y: number; left: number }; last: { x: number; y: number }; held: boolean; grips: number; gripping: boolean; fire?: MiliFire;
  /** Prepared: her fire, the body for the fatalities. */
  warm?: boolean; measured?: boolean; shield?: KombatShield;
}
const LET_GO = .24;
/** Figures of the Flammenteufel fight with fire. */
const burns = (id: FigureId) => (FIGURE_FACTION as Partial<Record<FigureId, string>>)[id] === "flammen";

export const kombatWorld: MatchWorldFactory = (host, read, fail) => {
  const first = read(), calm = first.reduced;
  const roster = first.cur.players.map(p => ({ ...p, figure: playedIdFor(first.characters[p.id], p.style) }));
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 60), rig = new T.Group();
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true }); renderer.localClippingEnabled = true;
  const key = new T.DirectionalLight(0xffedd7, 2.5), rim = new T.DirectionalLight(0xbfa8ff, .9);
  key.position.set(-2, 4, 3); rim.position.set(2.5, 3, -3); rig.add(key, rim); scene.add(rig, new T.HemisphereLight(0xfffaff, 0xbdb4dc, 2.1));
  camera.rotation.order = "YXZ";
  const lights = lightPool(scene), shots = createMiliShots(scene, calm);
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!;
  host.appendChild(canvas);
  const actors = new Map<string, Actor>(), ground = new T.Plane(new T.Vector3(0, 1, 0), 50);
  renderer.clippingPlanes = [ground];
  const frames = pacedFrames(), scale = renderScale();
  let ready: CharacterKit | undefined, disposed = false, last = performance.now(), w = 0, h = 0, seen = -1, compiled = false, shaders = false;
  let finish: Finish | undefined;

  const show = (a: Actor, clip: string, phase: number) => {
    const name = a.clips.has(clip) ? clip : a.clips.has(STAND_IN[clip] ?? "") ? STAND_IN[clip] : "fightIdle";
    if (a.clip !== name) { a.clip = name; a.model.preview(a.clips.get(name)!); }
    a.model.pose(0, Math.min(.9995, Math.max(0, phase)));
  };
  const place = new T.Vector3();
  const spot = (o: T.Object3D | undefined, out: T.Vector3) => o ? out.setFromMatrixPosition(o.matrixWorld) : out;

  /** Camera on the floor point drawn at `ax`: `yaw` 0 looks at the arena, a quarter turn at the frame of a fatality. */
  function aim(p: KombatPicture, yaw: number, at: T.Vector3) {
    const cos = Math.cos(PITCH);
    camera.left = -p.ax / p.s; camera.right = (w - p.ax) / p.s; camera.top = p.floor / p.s * cos; camera.bottom = (p.floor - h) / p.s * cos;
    camera.rotation.set(-PITCH, yaw, 0); camera.position.set(Math.sin(yaw) * cos, Math.sin(PITCH), Math.cos(yaw) * cos).multiplyScalar(25).add(at); camera.updateProjectionMatrix(); rig.rotation.y = yaw;
  }
  /** The fatalities two bodies play, built before the fight: `${winner}:${id}`; `undefined` for a pair that cannot. */
  const finishes = new Map<string, Finish | undefined>();
  /** The other two, where both play on as in the fight: `${winner}:${id}`. */
  const scenes = new Map<string, StagedFinish | undefined>();
  const built = (by: string, id: FatalityId) => finishes.has(`${by}:${id}`) || scenes.has(`${by}:${id}`);
  function build(id: FatalityId, by: Actor, on: Actor) {
    const actor = (a: Actor) => ({ figure: a.figure, group: a.model.group, height: HEIGHT, show: (clip: string, phase: number) => show(a, clip, phase), has: (clip: string) => a.clips.has(clip), solid: (on: boolean) => a.model.setSolid(on) });
    if (isStaged(id)) scenes.set(`${by.id}:${id}`, createStagedFinish(id, scene, actor(by), actor(on), calm));
    else { const made = createFinish(id, scene, actor(by), actor(on), calm); made?.rest(); finishes.set(`${by.id}:${id}`, made); }
    compiled = false; for (const a of [by, on]) a.clip = undefined;
  }
  /** The special attacks of the Garde and the Schattenklan, one of each per fighter: `${fighter}:${id}`. `guard`: how the golden guardian stands. */
  const specials = new Map<string, LiveSpecial>(), track = trackSpecials(), drawn = new Map<string, { x: number; y: number }>(), bursts = new Map<string, ReturnType<typeof createBurst>>(); let guard: T.AnimationClip | undefined;
  function equip(by: Actor, id: LiveId) {
    const steps = MOTIONS[ACT_OF[id]]!;
    specials.set(`${by.id}:${id}`, createLiveSpecial(id, scene, by.model.group, t => { const step = steps.find(s => t * 1000 < s.end) ?? steps.at(-1)!; show(by, step.clip, phaseOf(step, Math.min(t * 1000, step.end), false, false)); }, guard, calm));
    compiled = false; by.clip = undefined;
  }
  /** The ultis, dressed before the fight as well: `${attacker}:${opponent}`. */
  const ultis = new Map<string, UltiEffects>(), doubles: ReturnType<typeof riggedFigure>[] = [];
  function dress(by: Actor, on: Actor, faction: NonNullable<Exclude<Kombatant["faction"], "">>) {
    const body = (a: Actor) => ({ figure: a.figure, group: a.model.group, height: HEIGHT }), player = roster.find(r => r.id === by.id)!;
    const double = () => {
      const model = riggedFigure(ready!, by.figure, player.style, PLAYER_COLORS[player.style % PLAYER_COLORS.length], HEIGHT); doubles.push(model); let shown = "";
      return { group: model.group, show(clip: string, phase: number) { if (shown !== clip) { shown = clip; model.preview(by.clips.get(clip) ?? by.clips.get("fightIdle")!); } model.pose(0, phase); } };
    };
    ultis.set(`${by.id}:${on.id}`, createUltiEffects(faction, scene, body(by), body(on), GK.ultiGap, double, calm)); compiled = false;
  }
  /** One piece of preparation per picture: her fire, the special attacks, the bodies, the fatalities, the ultis, the shaders, last a first drawing of what they bring. */
  function prepare({ game: g, camX }: KombatPicture) {
    for (const a of actors.values()) if (a.fire && !a.warm) { a.warm = !a.fire.warm(); a.clip = undefined; return; }
    for (const by of actors.values()) {
      const faction = g.players[by.id]?.faction, id = faction && faction !== "flammen" ? LIVE_SPECIALS[faction].find(id => !specials.has(`${by.id}:${id}`)) : undefined;
      if (id) { if (!bursts.has(by.id)) bursts.set(by.id, createBurst(faction as "garde" | "schatten", scene, calm)); equip(by, id); return; }
    }
    if (g.phase !== "select") for (const by of actors.values()) for (const on of actors.values()) {
      const me = g.players[by.id], id = me?.faction ? FATALITIES[me.faction].map(f => f.id).find(id => !built(by.id, id)) : undefined; if (by === on || !id) continue;
      if (id === "nagel") for (const a of [by, on]) if (!a.measured) { a.model.setSolid(true); a.model.setSolid(false); a.measured = true; return; }
      build(id, by, on); return;
    }
    if (g.phase !== "select") for (const by of actors.values()) for (const on of actors.values()) {
      const faction = g.players[by.id]?.faction; if (by === on || !faction || ultis.has(`${by.id}:${on.id}`)) continue;
      by.shield ??= createShield(faction, scene, calm); dress(by, on, faction); return;
    }
    if (!compiled) { compiled = true; shaders = false; void renderer.compileAsync(scene, camera).catch(() => {}).then(() => { shaders = true; }); return; }
    // Some drivers finish a shader only when it draws: every special, ulti and fatality is drawn once, under the picture that follows.
    if (shaders) for (const s of specials.values()) if (s.warm(camX, camera.position)) { renderer.render(scene, camera); s.rest(); return; }
    if (shaders) for (const s of scenes.values()) if (s) { s.place(camX, 1); if (s.warm(camera.position)) { renderer.render(scene, camera); s.rest(); return; } }
    if (shaders) for (const u of ultis.values()) { u.place(camX, 1); if (u.warm()) { renderer.render(scene, camera); u.rest(); return; } }
  }
  function endFinish() { finish?.rest(); finish = undefined; for (const a of actors.values()) { a.clip = undefined; a.model.group.rotation.set(0, a.yaw, 0); } }

  function world(p: KombatPicture): Map<string, [number, number]> | void {
    if (!actors.size) return;
    const { game: g, frame: f } = p, now = f.simTime, dt = Math.min(.1, Math.max(0, (f.t - last) / 1000)); last = f.t;
    prepare(p);
    const next = p.scene && finishes.get(`${p.scene.winner}:${p.scene.id}`); if (finish && finish !== next) endFinish(); finish = next;
    const pair = finish && p.scene;
    // Always one plane, below everything unless somebody goes through the floor: their number is part of the shaders.
    ground.constant = p.scene && (p.scene.id === "schlund" || p.scene.id === "nagel") || p.ulti ? .004 : 50;
    const heads = new Map<string, [number, number]>(), bodies: LiveBody[] = [];
    if (p.scene) { track.clear(); for (const s of [...specials.values(), ...bursts.values()]) s.rest(); }
    const foeOf = (me: Kombatant) => p.fighters.find(o => o.me !== me)?.me;

    if (pair && finish) {
      const winner = p.fighters.find(o => o.me.id === pair.winner)!, base = pair.x - pair.face * finish.distance;
      for (const a of actors.values()) { a.model.group.visible = true; a.memory = undefined; if (a.shield) a.shield.group.visible = false; }
      for (const u of ultis.values()) u.rest();
      finish.update(pair.age, pair.face);
      const by = actors.get(pair.winner)!, on = actors.get(pair.loser)!;
      // The winner comes from wherever the fight ended; far away a Flammenteufel goes through the fire (see KISS_STEP in goldenKombat.tsx).
      const from = (winner.x - base) * pair.face; by.model.group.position.z += from; by.model.group.visible = winner.alpha > .5;
      for (const a of [by, on]) { a.blend.apply(dt); a.model.settle(dt); a.model.group.updateMatrixWorld(true); }
      for (const l of finish.lights) lights.add(l, scene, pair.face > 0 ? -1 : 1);
      for (const a of actors.values()) a.fire?.clear(); shots.clear(); lights.show();
      aim(p, -pair.face * Math.PI / 2, new T.Vector3(0, 0, (p.camX - base) * pair.face));
      host.dataset.fightClip = by.clip ?? ""; paint(); return heads;
    }

    aim(p, 0, new T.Vector3(p.camX, 0, 0));
    const stage = p.ulti && ultis.get(`${p.ulti.run.by}:${p.ulti.run.on}`), time = p.ulti ? p.ulti.t / 1000 : 0;
    for (const u of ultis.values()) if (u !== stage) u.rest(); if (stage && p.ulti) stage.place(p.ulti.run.base, p.ulti.run.face);
    const over = p.scene && isStaged(p.scene.id) ? { ...FINISHERS[p.scene.id], id: p.scene.id, t: p.scene.age / 1000, face: p.scene.face } : undefined, around = over && scenes.get(`${p.scene!.winner}:${over.id}`);
    for (const s of scenes.values()) if (s !== around) s?.rest(); if (over) around?.place(p.scene!.x, over.face);
    for (const { me, x, y, stop, alpha } of p.fighters) {
      const a = actors.get(me.id); if (!a) continue;
      const foe = foeOf(me), m = a.memory ??= newMemory(me), { model } = a, group = model.group, lost = p.scene?.loser === me.id ? over : undefined, winning = p.scene?.winner === me.id ? p.scene : undefined;
      const role = isUlti(me.act) ? "by" as const : me.stun === "ulti" ? "on" as const : undefined, staged = role && stage;
      const bound = me.stun === "hit" && f.cur.events.some(e => e.hit?.move === "bann" && e.ids[0] === me.id && sameHit(e, me.hurtAt));
      let pose = kombatPose(me, foe, g, now, m, bound);
      // The pose of a contact holds for its stop; the rules run on.
      if (stop !== undefined) {
        if (a.stop?.seq !== stop) { const e = f.cur.events.find(o => o.seq === stop); a.stop = { seq: stop, pose: e ? stopPose(me, foe, m, e.hit?.by === me.id, hitClassOf(e) ?? "light") : pose }; if (me.id === f.viewer && e) host.dataset.lastStop = `${hitClassOf(e)}:${stop}`; }
        pose = a.stop.pose;
      } else a.stop = undefined;
      if (winning && over) { if (over.t < over.until) pose = { clip: over.clip, phase: Math.min(1, over.t / over.takes), blend: 100 }; }
      else if (winning?.id === "luftkuss" && winning.age < 6800) pose = { clip: "kissStrike", phase: winning.age / 6800, blend: 80 };
      // The gold holds the staggering loser fast.
      if (lost?.id === "statue") pose = { clip: "dizzy", part: "gold", phase: stiffens(lost.t), blend: 140 };

      // Place: in the rules, in the grip of a throw, or on the way out of it.
      let px = x, py = y;
      const held = me.stun === "held" && !!foe && isThrow(foe.act);
      if (staged) a.off.left = 0;
      else if (held) { const at = gripPlace(me, { ...foe, x: p.fighters.find(o => o.me === foe)!.x, y: p.fighters.find(o => o.me === foe)!.y }, { x, y }, now); px = at.x; py = at.y; a.last = at; }
      else if (a.held) { const far = Math.abs(a.last.x - x) < 2; a.off = { x: far ? a.last.x - x : 0, y: far ? a.last.y - y : 0, left: LET_GO }; }
      a.held = held;
      if (!held && a.off.left > 0) { if (stop === undefined) a.off.left = Math.max(0, a.off.left - dt); const u = a.off.left / LET_GO, k = u * u * (3 - 2 * u); px += a.off.x * k; py += a.off.y * k; }
      drawn.set(me.id, { x: px, y: py });
      // Schattenschritt: into the floor and out of it again.
      if (me.act === "sSchritt" && specials.has(`${me.id}:shadowStep`)) py -= sunk((now - me.actAt) / 1000);
      if (lost) { const [away, up] = loserWay(lost.id, lost.t); px += away * lost.face; py += up; }

      if (staged) a.held = true;
      const flying = me.stun === "air" && !!m.thrown, throwing = isThrow(me.act) && (m.gripped || foe?.stun === "held"), face = held ? -foe!.face : flying ? m.face : me.face, goal = face * (held || flying || throwing || staged ? STRAIGHT : SIDE);
      const jumped = Math.abs(px - group.position.x) > 1.6; a.yaw = jumped || pose.hidden ? goal : a.yaw + Math.max(-TURN * dt, Math.min(TURN * dt, goal - a.yaw));
      group.position.set(px, py, 0); group.rotation.set(0, a.yaw, 0);
      group.visible = !pose.hidden && alpha > .02 && !(lost && lost.t >= lost.gone);
      const action = `${pose.clip}:${pose.part ?? (pose.step ? `${me.actAt}:${pose.step.start}` : "")}`;
      if (a.key !== undefined && a.key !== action) a.blend.begin(jumped ? 0 : pose.blend);
      a.key = action;
      show(a, pose.clip, pose.phase); if (staged) { group.updateMatrixWorld(true); staged.limbs(role, time); }
      a.blend.apply(dt); model.settle(dt); group.updateMatrixWorld(true);
      if (staged) { if (role === "on") staged.hold(time); a.last = { x: group.position.x, y: group.position.y }; }
      if (a.shield) {
        const caught = f.cur.events.reduce((at, e) => e.ids[0] === me.id && e.hit?.by !== me.id && (hitClassOf(e) === "block" || hitClassOf(e) === "parry") && e.at <= now ? Math.max(at, e.at) : at, -1e6), parry = me.boost ? GK.boostParry : GK.parry, strong = me.act === "gSchild" && !specials.has(`${me.id}:goldShield`) && now - me.actAt >= parry[0] - 60 && now - me.actAt < parry[1];
        a.shield.update({ up: !p.scene && !staged && !me.act && (me.guard || me.stun === "block") || strong, low: me.crouch, x: px, y: py, face: me.face, hit: now - caught, strong }, dt, now / 1000);
      }
      if (me.id === f.viewer) host.dataset.fightClip = a.clip ?? "";

      const head = spot(a.head, new T.Vector3()), hips = spot(a.hips, new T.Vector3()); head.y += .1; heads.set(me.id, [head.x, head.y]);
      const flames = f.cur.events.some(e => e.ids[0] === me.id && e.hit?.by !== me.id && now - e.at >= 0 && now - e.at < 480 && e.hit?.move !== "gift" && (e.kind === "throw" || hitClassOf(e) === "heavy") && g.players[e.hit?.by ?? ""]?.faction === "flammen");
      bodies.push({ id: me.id, head: head.clone().add(place.set(0, .02, .08)), hips, gassed: Boolean(me.gassed) || (me.dazedUntil ?? 0) > now, burning: flames });
      if (a.fire) {
        const gripped = throwing && Boolean(pose.step); if (gripped && !a.gripping) a.grips++; a.gripping = gripped;
        const t = pose.phase * (CLIPS.get(pose.clip)?.ms ?? 0) / 1000, name = staged ? `ulti:${me.actAt}` : gripped ? `griff:${a.grips}` : pose.step ? action : pose.clip, ids = pose.clip === "fireLeap" ? ["fireLeap:out", "fireLeap:in"] as FireClip[] : isFireClip(pose.clip) && a.clip === pose.clip ? [pose.clip] : [];
        if (p.scene) a.fire.clear(); else a.fire.update(ids.map(id => ({ id, key: name, t })), { x: px, y: py, yaw: a.yaw, stands: me.ground && !me.stun }, dt, lights, a.yaw > 0 ? -1 : 1);
        // Measuring a clip on the way poses her differently.
        if (a.clip !== pose.clip) { show(a, pose.clip, pose.phase); group.updateMatrixWorld(true); }
      }
    }
    if (!p.scene) {
      const running = new Set<string>();
      for (const run of track.update({ game: g, time: f.cur.time, now, events: f.cur.events, at: id => drawn.get(id) })) { const key = `${run.by}:${run.id}`, special = specials.get(key); if (special) { special.update(run, camera.position); running.add(key); } }
      for (const [key, special] of specials) { if (!running.has(key)) special.rest(); p.shown.add(key); }
      for (const [by, burst] of bursts) { const e = bareHit(f.cur.events, by, now), on = e && drawn.get(e.ids[0]); if (e?.hit) burst.update(e.hit.x, e.hit.y, Math.sign((on?.x ?? e.hit.x) - (drawn.get(by)?.x ?? e.hit.x)) || 1, (now - e.at) / 1000); else burst.rest(); }
      // What comes out of the ground stays hidden below it.
      if (running.size) ground.constant = .004;
      host.dataset.specials = [...running].map(key => key.slice(key.lastIndexOf(":") + 1)).join(" ");
    }
    const live: LiveShot[] = g.shots.map(s => { const b = p.prev.shots?.find(o => o.id === s.id); return { id: s.id, kind: s.kind, x: b ? b.x + (s.x - b.x) * f.alpha : s.x, y: s.y, dir: s.vx < 0 ? -1 as const : 1 as const, age: now - s.born, life: s.kind === "gift" ? s.boost ? 1250 : 1050 : undefined, strong: Boolean(s.boost) }; });
    for (const e of f.cur.events) if (e.seq > seen) { if (e.hit?.move === "feuerball" && now - e.at < 220) { const by = g.players[e.hit.by]; shots.hit(e.hit.x, e.hit.y, by && by.x > e.hit.x ? -1 : 1); } seen = Math.max(seen, e.seq); }
    if (stage) { stage.update(time, dt); for (const l of stage.lights) lights.add(l, stage.frame, -1); }
    if (over) { around?.update(over.t, camera.position); host.dataset.fatality = around ? over.id : ""; } else delete host.dataset.fatality;
    shots.update(p.scene ? [] : live, bodies, dt, lights); lights.show(); paint();
    return heads;
  }
  function paint() { renderer.render(scene, camera); ctx.drawImage(renderer.domElement, 0, 0, w, h); }

  const draw = () => {
    if (disposed) return;
    try {
      const f = read();
      if (w !== host.clientWidth || h !== host.clientHeight) {
        w = host.clientWidth; h = host.clientHeight; const dpr = scale;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); renderer.setSize(canvas.width, canvas.height, false);
      }
      const top = parseFloat(getComputedStyle(host).getPropertyValue("--match-top")) || 0;
      if (w && h) render(ctx, { ...f, w, h, top }, world);
      frames.request(draw);
    } catch (error) { console.warn("Golden Kombat: 3D-Ansicht beendet", error); fail(); }
  };
  renderer.domElement.addEventListener("webglcontextlost", fail);

  const load = async () => {
    const kiss = roster.some(p => burns(p.figure));
    const [loaded, packs, foes, stance] = await Promise.all([loadCharacterKit(roster.map(p => p.figure)),
      Promise.all(roster.map(p => loadFightClips(p.figure))),
      // How a stand-in falls in the cloud and burns (the packs of the figures hold that); without it falls as always.
      Promise.all(roster.map(p => kiss && fightPack(p.figure) !== "max" && fightPack(p.figure) !== "mili" ? loadClips("lab/mili-foe.kit.glb").catch(() => undefined) : undefined)),
      // The golden guardian is a base human: he needs their guard, whoever fights.
      roster.some(p => fightPack(p.figure) === "kit") ? undefined : loadFightClips("rig_malik").catch(() => undefined)]);
    if (disposed) return; const kit = ready = loaded; guard = (stance ?? packs[roster.findIndex(p => fightPack(p.figure) === "kit")])?.clips.find(c => c.name === "fightIdle");
    roster.forEach((p, i) => {
      const model = riggedFigure(kit, p.figure, p.style, PLAYER_COLORS[p.style % PLAYER_COLORS.length], HEIGHT), spec = FIGURE_SPECS[p.figure], own = spec.kind === "own" ? kit.own[spec.file] : undefined;
      const clips = new Map((own?.clips ?? kit.clips).map(c => [c.name, c]));
      for (const c of foes[i]?.clips ?? []) if (c.name === "gassed" || c.name === "kissVictim") clips.set(c.name, c);
      for (const c of packs[i].clips) clips.set(c.name, c);
      const { group } = model, bone = (...names: string[]) => names.map(n => group.getObjectByName(n)).find(Boolean);
      const actor: Actor = { id: p.id, figure: p.figure, model, clips, blend: blender(group, clips.values()), head: bone("Head"), hips: bone("Hips", "pelvis"), yaw: i ? -SIDE : SIDE, off: { x: 0, y: 0, left: 0 }, last: { x: 0, y: 0 }, held: false, grips: 0, gripping: false };
      if (burns(p.figure)) actor.fire = createMiliFire(scene, group, (clip, t) => { const c = clips.get(clip) ?? clips.get("fightIdle")!; show(actor, clip, t / c.duration); }, calm);
      actors.set(p.id, actor); scene.add(group);
    });
    if (kiss) shots.prepare(roster.map(p => p.id));
    host.dataset.fighters = roster.map(p => p.figure).join(" ");
  };
  draw();
  void load().catch(error => { if (!disposed) { console.warn("Golden Kombat: Figuren nicht geladen", error); fail(); } });
  return { dispose() {
    disposed = true; frames.cancel(); renderer.domElement.removeEventListener("webglcontextlost", fail);
    for (const f of finishes.values()) f?.dispose(); for (const s of scenes.values()) s?.dispose(); for (const u of ultis.values()) u.dispose(); for (const s of [...specials.values(), ...bursts.values()]) s.dispose(); for (const d of doubles) d.dispose(); shots.dispose(); lights.dispose(); for (const a of actors.values()) { a.shield?.dispose(); a.fire?.dispose(); a.model.dispose(); }
    renderer.dispose(); canvas.remove(); delete host.dataset.fightClip; delete host.dataset.fatality; delete host.dataset.specials; delete host.dataset.fighters; delete host.dataset.lastStop;
  } };
};

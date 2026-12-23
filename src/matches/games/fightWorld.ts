import * as T from "three";
import { SK, type FightGame } from "../../../shared/matches/schulterkampf";
import { FIGURE_SPECS, loadCharacterKit, ownLoopClip, playedIdFor, riggedFigure } from "../../three/riggedFigure";
import { BROAD_PACKS, MILI_PACK, loadClipUrl, loadClips, withTracks } from "../../three/animationStyles";
import { PLAYER_COLORS } from "../../three/sceneKit";
import type { MatchFrame, MatchWorldFactory } from "../client";
import { fightPose } from "./fightMotion";
import { CATCH_UP_MS, poseStop } from "./hitFeedback";

// Vite fingerprints the very same GLBs as the Unity build. Gallery comparisons stay separate.
const kitUrl = new URL("../../../unity/GoldenSchmidtUnity/Assets/GSG/Models/fight_anims.glb", import.meta.url).href;
const maxUrl = new URL("../../../unity/GoldenSchmidtUnity/Assets/GSG/Models/max_fight.glb", import.meta.url).href;

type Render = (ctx: CanvasRenderingContext2D, f: MatchFrame, fighters?: (scale: number, centerX: number, floor: number) => void) => void;

/** Composite a single transparent 3D pass between the arena and the canvas effects. */
export function fightWorld(render: Render): MatchWorldFactory {
  return (host, read, fail) => {
    const first = read();
    const roster = first.cur.players.map(p => ({ ...p, figure: playedIdFor(first.characters[p.id], p.style) }));
    const scene = new T.Scene(), camera = new T.OrthographicCamera();
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    const key = new T.DirectionalLight(0xffedd7, 2.2);
    key.position.set(-2, 4, 3);
    scene.add(key, new T.HemisphereLight(0xfffaff, 0xb9cfe5, 2));
    camera.position.z = 10;
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!;
    host.appendChild(canvas);
    // `hold`: where the figure stood when its pose stop began (K06); it catches up with the simulation afterwards.
    const actors = new Map<string, { model: ReturnType<typeof riggedFigure>; clips: Map<string, T.AnimationClip>; clip?: string; at?: number;
      ground?: boolean; jumps?: number; transition?: { at: number; clip: string; ms: number };
      stopSeq?: number; hold?: T.Vector3 }>();
    let disposed = false, frame = 0, last = performance.now(), w = 0, h = 0;
    const draw = () => {
      if (disposed) return;
      try {
        const f = read(), game = f.cur.game as FightGame, prev = f.prev.game as FightGame;
        const dt = Math.min(.1, Math.max(0, (f.t - last) / 1000));
        last = f.t;
        if (w !== host.clientWidth || h !== host.clientHeight) {
          w = host.clientWidth; h = host.clientHeight;
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderer.setSize(canvas.width, canvas.height, false);
        }
        const top = parseFloat(getComputedStyle(host).getPropertyValue("--match-top")) || 0;
        if (w && h) render(ctx, { ...f, w, h, top }, !actors.size ? undefined : (scale, center, floor) => {
          camera.left = -center / scale; camera.right = (w - center) / scale;
          camera.top = floor / scale; camera.bottom = (floor - h) / scale;
          camera.updateProjectionMatrix();
          for (const [id, actor] of actors) {
            const b = game.players[id], before = prev.players[id], { model } = actor;
            model.group.visible = !!b && b.outAt < 0 && b.respawnAt < 0;
            if (!model.group.visible) continue;
            const blend = before && Math.hypot(before.x - b.x, before.y - b.y) <= 3 ? 1 - f.alpha : 0;
            const x = b.x + ((before?.x ?? b.x) - b.x) * blend, y = b.y + ((before?.y ?? b.y) - b.y) * blend;
            // Pose stop: attacker and target hold pose and place at the contact, then catch up (the rules run on).
            const stop = poseStop(f.cur.events, id, f.simTime);
            if (stop && f.simTime < stop.until) {
              if (actor.stopSeq !== stop.seq) {
                actor.stopSeq = stop.seq; actor.hold = model.group.position.clone();
                host.dataset.lastStop = `${stop.cls}:${stop.seq}`;
              }
              model.group.position.copy(actor.hold!);
              continue;
            }
            const behind = stop && actor.hold ? (f.simTime - stop.until) / CATCH_UP_MS : 1;
            if (behind < 1) model.group.position.lerpVectors(actor.hold!, new T.Vector3(x, y, 0), Math.max(0, behind));
            else { model.group.position.set(x, y, 0); actor.hold = undefined; }
            model.group.rotation.y = b.face * 1.24;
            const blocked = b.act === "block" || b.act === "blockLow" ? f.cur.events.find(e => e.kind === "block" && e.ids[0] === id && f.simTime - e.at < 260) : undefined;
            const won = game.winner === id, ground = b.ground >= 0;
            const lastHit = b.hitUntil > f.simTime ? f.cur.events.findLast(e =>
              (e.kind === "hit" || e.kind === "bighit") && e.ids[0] === id && e.at <= f.simTime) : undefined;
            let { clip, phase } = fightPose(b, f.simTime, blocked?.at ?? -1, won, lastHit);
            // Do not assume a take-off when joining a match mid-flight. Attacks always take priority.
            if (b.act || won || b.ledge || b.hitUntil > f.simTime) actor.transition = undefined;
            else if (!ground && b.airJumps < (actor.jumps ?? 0)) actor.transition = { at: f.simTime, clip: "ninjaStart", ms: 300 };
            else if (!ground && actor.ground && b.vy > 5) actor.transition = { at: f.simTime, clip: "jumpStart", ms: 300 };
            else if (ground && actor.ground === false) actor.transition = { at: f.simTime, clip: "land", ms: 350 };
            actor.ground = ground; actor.jumps = b.airJumps;
            const tr = actor.transition;
            if (tr && f.simTime >= tr.at && f.simTime < tr.at + tr.ms) {
              clip = tr.clip; phase = (f.simTime - tr.at) / tr.ms;
            } else actor.transition = undefined;
            if (clip !== actor.clip || actor.at !== b.actAt) {
              actor.clip = clip; actor.at = b.actAt;
              model.preview(actor.clips.get(clip)!);
              if (id === f.viewer) host.dataset.fightClip = clip;
            }
            model.update(dt, phase);
          }
          renderer.render(scene, camera);
          ctx.drawImage(renderer.domElement, 0, 0, w, h);
        });
        frame = requestAnimationFrame(draw);
      } catch { fail(); }
    };
    renderer.domElement.addEventListener("webglcontextlost", fail);
    const load = async () => {
      const [kit, packs, broad] = await Promise.all([loadCharacterKit(roster.map(p => p.figure)),
        Promise.all(roster.map(p => p.figure === "lab_mili" ? loadClips(MILI_PACK) : loadClipUrl(FIGURE_SPECS[p.figure].kind === "own" ? maxUrl : kitUrl))),
        // Without its corrections a broad figure still fights: the arms only stand closer to the body.
        Promise.all(roster.map(p => BROAD_PACKS[p.figure] ? loadClips(BROAD_PACKS[p.figure]!).catch(() => undefined) : undefined))]);
      if (disposed) return;
      roster.forEach((p, i) => {
        const model = riggedFigure(kit, p.figure, p.style, PLAYER_COLORS[p.style % PLAYER_COLORS.length], SK.height);
        const spec = FIGURE_SPECS[p.figure], own = spec.kind === "own" ? kit.own[spec.file] : undefined;
        const clips = new Map((own?.clips ?? kit.clips).map(c => [c.name, c]));
        if (own) for (const loop of ["jog", "sprint"] as const) clips.set(loop, clips.get(ownLoopClip(p.figure, loop))!);
        for (const c of broad[i] ? withTracks(packs[i].clips, broad[i]!.clips) : packs[i].clips) clips.set(c.name, c);
        actors.set(p.id, { model, clips });
        scene.add(model.group);
      });
    };
    draw();
    void load().catch(() => { if (!disposed) fail(); });
    return { dispose() {
      disposed = true; cancelAnimationFrame(frame);
      renderer.domElement.removeEventListener("webglcontextlost", fail);
      for (const { model } of actors.values()) model.dispose();
      renderer.dispose(); canvas.remove(); delete host.dataset.fightClip;
    } };
  };
}

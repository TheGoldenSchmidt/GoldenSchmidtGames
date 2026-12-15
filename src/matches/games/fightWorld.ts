import * as T from "three";
import { SK, type FightGame } from "../../../shared/matches/schulterkampf";
import { loadCharacterKit, riggedFigure, riggedIdFor } from "../../three/riggedFigure";
import { combatFile, loadClips } from "../../three/animationStyles";
import { PLAYER_COLORS } from "../../three/sceneKit";
import type { MatchFrame, MatchWorldFactory } from "../client";
import { fightPose } from "./fightMotion";

type Render = (ctx: CanvasRenderingContext2D, f: MatchFrame, fighters?: (scale: number, centerX: number, floor: number) => void) => void;

/** Composite a single transparent 3D pass between the arena and the canvas effects. */
export function fightWorld(render: Render): MatchWorldFactory {
  return (host, read, fail) => {
    const first = read();
    const roster = first.cur.players.map(p => ({ ...p, figure: riggedIdFor(first.characters[p.id], p.style) }));
    const scene = new T.Scene(), camera = new T.OrthographicCamera();
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    const key = new T.DirectionalLight(0xffedd7, 2.2);
    key.position.set(-2, 4, 3);
    scene.add(key, new T.HemisphereLight(0xfffaff, 0xb9cfe5, 2));
    camera.position.z = 10;
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d")!;
    host.appendChild(canvas);
    const actors = new Map<string, { model: ReturnType<typeof riggedFigure>; clips: Map<string, T.AnimationClip>; clip?: string; at?: number }>();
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
            model.group.position.set(b.x + ((before?.x ?? b.x) - b.x) * blend,
              b.y + ((before?.y ?? b.y) - b.y) * blend - (b.act === "air" ? .26 : 0), 0);
            model.group.rotation.y = b.face * 1.24;
            const blocked = b.act === "block" ? f.cur.events.find(e => e.kind === "block" && e.ids[0] === id && f.simTime - e.at < 260) : undefined;
            const { clip, phase } = fightPose(b, f.simTime, blocked?.at ?? -1, game.winner === id);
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
      const [kit, packs] = await Promise.all([loadCharacterKit(roster.map(p => p.figure)),
        Promise.all(roster.map(p => loadClips(combatFile(p.figure)!)))]);
      if (disposed) return;
      roster.forEach((p, i) => {
        const model = riggedFigure(kit, p.figure, p.style, PLAYER_COLORS[p.style % PLAYER_COLORS.length], SK.height);
        actors.set(p.id, { model, clips: new Map(packs[i].clips.map(c => [c.name, c])) });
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

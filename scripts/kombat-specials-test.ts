/**
 * Golden Kombat in the web view: where the effects of the special attacks stand (src/matches/games/kombatSpecials.ts,
 * drawn by src/three/liveSpecial.ts). Plays every scenario of the rules and whole bot matches, three pictures per step,
 * and holds each effect against the rules: shots fly where the rules say, a blow lands with its burst, bands hold as long
 * as the opponent does, and nothing stays behind.
 * Run alone with `npx tsx scripts/kombat-specials-test.ts`; golden-kombat-test runs it with test:rules.
 */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { advanceMatch, botMatchInput, createMatch, setMatchControl } from "../shared/matches/framework";
import { GK, MOVES, SHOTS, type KombatGame, type Move } from "../shared/matches/goldenKombat";
import type { MatchEvent, MatchState } from "../shared/matches/types";
import { ACT_OF, bareHit, hauled, LIVE_SCENES, LIVE_SPECIALS, shotSpecial, specialOf, trackSpecials, type LiveId } from "../src/matches/games/kombatSpecials";
import { GOLDEN_KOMBAT_SCENARIOS } from "./fight-scenarios/goldenKombat";
import { runScenario } from "./fight-scenarios/runner";

const PICTURES = 3, STEP = 50, THROWN: readonly LiveId[] = ["goldCoin", "shadowBlade", "goldBind"];

/** Holds the effects of one match against its rules, step by step. */
function watcher(title: string, seen: Map<LiveId, number>) {
  const track = trackSpecials(), last = new Map<string, number>(), born = new Map<string, number>(); let before: KombatGame | undefined, hooked: { id: string; x: number } | undefined;
  return (s: MatchState<any>) => {
    const cur = structuredClone(s.game) as KombatGame, prev = before ?? cur; before = cur; if (cur.phase === "select" || cur.phase === "vs") return;
    const all = Object.values(cur.players), foeOf = (id: string) => all.find(o => o.id !== id);
    for (let i = 0; i < PICTURES; i++) {
      const a = i / PICTURES, now = s.time + a * STEP, events = s.events as MatchEvent[];
      // As goldenKombat.tsx draws the bodies: between two states, except over a jump.
      const place = (id: string) => { const p = prev.players[id], q = cur.players[id]; if (!q) return undefined; const x = !p || Math.abs(q.x - p.x) > 1.5 ? q.x : p.x + (q.x - p.x) * a; return { x: hauled(q, foeOf(id), events, now, x), y: p ? p.y + (q.y - p.y) * a : q.y }; };
      const runs = track.update({ game: cur, time: s.time, now, events, at: place }), of = (id: LiveId, by: string) => runs.find(r => r.id === id && r.by === by), where = `${title} @${Math.round(now)}`;

      for (const r of runs) {
        const scene = LIVE_SCENES[r.id], me = cur.players[r.by], note = `${where}: ${r.id}`, key = `${r.by}:${r.id}:${r.key}`; seen.set(r.id, (seen.get(r.id) ?? 0) + 1);
        assert.ok([r.t, r.x, r.y, r.along, r.up, r.scale, r.far, r.mark, r.lift, r.flown].every(Number.isFinite), `${note} hat keinen Ort`);
        assert.ok(r.t < scene.length && r.t > -1 && r.scale > 0 && r.scale <= 1.3 && Math.abs(r.face) === 1, `${note} außerhalb seines Ablaufs (${r.t})`);
        assert.ok(me.faction === "garde" || me.faction === "schatten", note); assert.ok(LIVE_SPECIALS[me.faction as "garde" | "schatten"].includes(r.id), `${note} gehört nicht zu ${me.faction}`);
        assert.ok(r.t >= (last.get(key) ?? -1) - 1e-9, `${note} läuft zurück: ${last.get(key)} → ${r.t}`); last.set(key, r.t);
        if (!born.has(key)) born.set(key, now); assert.ok(now - born.get(key)! < 6000, `${note} bleibt stehen`);
        assert.ok(r.x > GK.arena.x0 - 1.5 && r.x < GK.arena.x1 + 1.5, `${note} liegt neben der Arena (${r.x})`);
      }

      // Every shot has its effect, at the place of the rules.
      for (const shot of cur.shots) {
        const id = shotSpecial(shot.kind); if (!id) continue;
        const r = of(id, shot.owner), scene = LIVE_SCENES[id], note = `${where}: ${id}`; assert.ok(r, `${note} fehlt zum Geschoss`);
        const flies = shot.x + shot.vx * (now - s.time) / 1000, world = (z: number) => r.x + r.face * r.scale * (z - r.along);
        if (THROWN.includes(id)) assert.ok(Math.abs(world(.7 + SHOTS[shot.kind].speed * (r.t - scene.cast)) - flies) < .06, `${note} fliegt neben dem Geschoss`);
        else if (id === "chainHook") assert.ok(Math.abs(world(r.far) - flies) < .35, `${note}: Haken ${world(r.far)} statt ${flies}`);
        else if (id === "goldStatue") assert.ok(Math.abs(r.x - shot.x) < 1e-9, `${note} steht falsch`);
        else assert.ok(Math.abs(world(r.far) - shot.x) < .02, `${note} bricht falsch aus`);
      }

      // Whatever connects is on screen at that moment, with its burst.
      for (const e of events) {
        const h = e.hit; if (!h || now < e.at || now - e.at >= STEP / PICTURES || h.cls === "block" || h.cls === "parry" || h.cls === "break") continue;
        const id = specialOf(h.move as never) ?? shotSpecial(h.move as never), foe = cur.players[e.ids[0]]; if (!id || cur.phase !== "fight" || foe?.stun === "fatal") continue;
        const r = of(id, h.by), scene = LIVE_SCENES[id], note = `${where}: ${id}`; assert.ok(r, `${note} trifft unsichtbar`);
        if (THROWN.includes(id) || id === "chainHook" || id === "goldShield") assert.ok(r.t >= scene.hit - 1e-6 && r.t < scene.hit + .12, `${note} trifft bei ${r.t} statt ${scene.hit}`);
        else if (id === "shadowStep") assert.ok(Math.abs(r.t - scene.hit) < .15, `${note} trifft bei ${r.t} statt ${scene.hit}`);
        else assert.equal(bareHit(events, h.by, now)?.ids[0], e.ids[0], `${note} ohne Einschlag`);
      }

      for (const me of all) {
        const foe = foeOf(me.id); if (!foe) continue;
        // Goldbann: the bands are closed as long as the opponent stands bound.
        const bann = events.find(e => e.hit?.move === "bann" && e.ids[0] === me.id && e.hit.cls !== "block" && e.at - me.hurtAt >= 0 && e.at - me.hurtAt <= STEP);
        if (bann && me.stun === "hit" && now >= bann.at && now < me.stunUntil && cur.phase === "fight") { const r = of("goldBind", foe.id), scene = LIVE_SCENES.goldBind; assert.ok(r && r.t >= scene.hit && r.t < scene.end, `${where}: Bänder offen, Gegner gebunden`); assert.ok(Math.abs(r.x - place(me.id)!.x) < .02, `${where}: Bänder neben dem Gegner`); }
        // Knocked out of a slam before it lands: nothing of it comes down.
        for (const id of ["goldHammer", "shadowMoon"] as const) { const r = of(id, me.id); if (r && me.stun && now - r.key < (MOVES[ACT_OF[id]] as Move).slam![1]) assert.fail(`${where}: ${id} schlägt trotz Treffer ein`); }
        // Schattenkette: from the hook to the thrower without a jump.
        const x = place(me.id)!.x, hook = events.some(e => e.hit?.move === "kette" && e.ids[0] === me.id && e.hit.cls !== "block" && now >= e.at && now - e.at < 400 && e.at - me.hurtAt <= STEP && e.at >= me.hurtAt);
        if (hook && me.stun === "hit") { if (hooked?.id === me.id) assert.ok(Math.abs(x - hooked.x) < .75, `${where}: Sprung an der Kette ${hooked.x} → ${x}`); hooked = { id: me.id, x }; } else if (hooked?.id === me.id) hooked = undefined;
      }
    }
  };
}

export function checkKombatSpecials() {
  const seen = new Map<LiveId, number>();
  for (const sc of GOLDEN_KOMBAT_SCENARIOS) { const look = watcher(sc.id, seen); runScenario(sc, ({ s }) => look(s)); }
  // Whole matches: whatever comes together there.
  for (let seed = 1; seed <= 4; seed++) {
    const s = createMatch("goldenkombat", [{ id: "p0", style: 0 }, { id: "p1", style: 1 }], 400 + seed) as MatchState<any>, look = watcher(`Partie ${seed}`, seen); let n = 0;
    while (!s.done && s.time < 240_000) { n++; for (const p of s.players) { const input = botMatchInput(s, p.id); if (input) setMatchControl(s, p.id, input, n, s.time); } advanceMatch(s, s.time + STEP); look(s); }
    assert.ok(s.done, `Partie ${seed} endet nicht`);
  }
  for (const id of Object.keys(ACT_OF) as LiveId[]) assert.ok(seen.get(id), `${id} kommt nie auf den Bildschirm`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { checkKombatSpecials(); console.log("Effekte der Spezialangriffe stimmen mit den Regeln überein."); }

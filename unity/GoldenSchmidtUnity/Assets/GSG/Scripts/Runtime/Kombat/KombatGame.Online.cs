using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace GSG.Kombat
{
    /// <summary>
    /// Online (<c>?spiel=online</c>): the room computes the fight, every snapshot (shared/matches/
    /// goldenKombat.ts via src/unityMatch.ts) is loaded into <see cref="KombatSim"/> and run ahead by
    /// the measured delay with the own recent stick and the taps the room has not counted yet; the
    /// opponent keeps guard, crouch and walking direction. So the own fighter answers at once; hits,
    /// rounds and the fatality come from the room alone (predicted ones are overwritten by the next
    /// snapshot, corrections fade out).
    /// </summary>
    public partial class KombatGame
    {
        [Serializable] class SnapQueued { public string k; public double x, y, at; public bool boost; }
        [Serializable] class SnapDir { public int d; public double at; }
        [Serializable] class SnapFighter
        {
            public string id, faction, act, stun;
            public int face, rounds, combo, juggle, landed, blocked, dir, usedA, usedB, usedN;
            public double x, y, vx, vy, hp, meter, dealt, actAt, stunUntil, invUntil, hurtAt, blockAt, gassed, dazedUntil, gasSafeUntil, force;
            public bool ground, crouch, guard, airUsed, fatality, fired, gone, boost, comeback, noBreak;
            public string[] hitIds; public SnapQueued[] queue; public SnapDir[] hist;
        }
        [Serializable] class SnapShot { public int id; public string kind, owner; public double x, y, vx, born; public bool boost; }
        [Serializable] class Snap
        {
            public double time, phaseAt, roundStart; public int round, nextId; public bool training, done, decided, flawless;
            public string phase, roundWinner, roundEnd, winner, loser, finisher, fatality;
            public SnapFighter[] fighters; public SnapShot[] shots; public OnlineEvent[] events;
        }

        class Tap { public float at; public string kind; public int value, number; public double x, y; public bool ha, hb; }

        readonly List<(float at, KombatInput input)> inputLog = new();
        /// <summary>The last stick direction, so a tap just after letting go still carries it (as the app's kombatPackets).</summary>
        readonly CombatKit.AimMemory aim = new();
        readonly List<Tap> taps = new();
        int sentA, sentB, sentN, baseA = -1, baseB, baseN, lastEvent = -1;
        /// <summary>Seconds a snapshot lags behind this device's input (measured from tap to the room counting it).</summary>
        float lead = 0.12f, receivedAt;

        // ---- own controls ----------------------------------------------------------------------

        void OnlineControls()
        {
            var input = StickInput();
            float now = Time.unscaledTime;
            inputLog.Add((now, input));
            while (inputLog.Count > 0 && now - inputLog[0].at > 2f) inputLog.RemoveAt(0);
            aim.Track(input.x, input.y, now * 1000.0);
            MatchBridge.Input((float)input.x, (float)input.y, 0f, 0f, input.ha, input.hb);
            if (me >= 0) sim.inputs[me] = input;
            if (Stepped(input)) Send("n", KombatSim.CmdDash, input);
            if (hud.Pressed("a")) Send("a", 0, input);
            if (hud.Pressed("b")) Send(V2 ? "n" : "b", V2 ? KombatSim.CmdJump : 0, input);
            if (hud.Pressed("bl")) Send("n", KombatSim.CmdBlock, input);
            if (hud.Pressed("sp")) Send("n", V2 ? KombatSim.CmdSpecialV2 : KombatSim.CmdSpecial, input);
            if (hud.Pressed("su")) Send("n", KombatSim.CmdSuper, input);
            if (hud.Pressed("th")) Send("n", KombatSim.CmdThrow, input);
        }

        /// <summary>A tap to the room (after the current stick, which the rules read at the tap) and at once to the prediction.
        /// The app gives a tap without direction the one let go just before; the prediction does the same.</summary>
        void Send(string kind, int value, KombatInput input)
        {
            MatchBridge.Input((float)input.x, (float)input.y, 0f, 0f, input.ha, input.hb, now: true);
            if (kind == "n") MatchBridge.Command(value); else MatchBridge.Press(kind);
            if (training) return;
            var (x, y) = aim.AtTap(input.x, input.y, Time.unscaledTime * 1000.0);
            int number = kind == "a" ? ++sentA : kind == "b" ? ++sentB : ++sentN;
            taps.Add(new Tap { at = Time.unscaledTime, kind = kind, value = value, number = number, x = x, y = y, ha = input.ha, hb = input.hb });
            if (me < 0) return;
            var held = sim.inputs[me];
            sim.inputs[me] = new KombatInput { x = x, y = y, ha = input.ha, hb = input.hb };
            sim.Press(me, kind, value);
            sim.inputs[me] = held;
        }

        KombatInput InputAt(float at)
        {
            for (int i = inputLog.Count - 1; i >= 0; i--) if (inputLog[i].at <= at) return inputLog[i].input;
            return inputLog.Count > 0 ? inputLog[0].input : default;
        }

        /// <summary>Between snapshots the prediction keeps running in rules steps.</summary>
        void StepPrediction(float dt)
        {
            if (phase != Phase.Play || sim.done) { acc = 0f; return; }
            // The local training already sends each 50 ms step. Only interpolate poses between steps.
            if (training) { acc = trainingPaused ? 0f : Mathf.Min(StepTime, Time.unscaledTime - receivedAt); return; }
            acc += dt;
            int guard = 0;
            while (acc >= StepTime && guard++ < 4)
            {
                acc -= StepTime;
                Advance();
                sim.events.Clear();
            }
        }

        // ---- snapshots ---------------------------------------------------------------------------

        public void OnSnapshot(string json)
        {
            var snap = JsonUtility.FromJson<Snap>(json);
            if (snap?.fighters == null || snap.fighters.Length != views.Count) return;
            double elapsed = snap.time - sim.time;
            bool nextStep = built && training && snap.training && !trainingPaused;
            // A second publication of the same step (menu, values) must not restart its clock.
            if (!nextStep || elapsed != 0) receivedAt = Time.unscaledTime;
            training = snap.training;
            var mine = me >= 0 ? snap.fighters[me] : null;
            if (mine != null) Acknowledge(mine);
            var drawn = views.Select(v => v.root.position).ToArray();
            Load(snap);
            if (!training) Predict(snap);
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                var at = W(b.x, b.y + Half) + Vector3.down * v.sink;
                var jump = (Vector2)(drawn[i] - at);
                // Keep the picture continuous: the difference fades out (not across new rounds or teleports).
                v.offset = !training && built && jump.magnitude < 1.5f ? jump : Vector2.zero;
                if (nextStep && elapsed == 0 && b.x == v.curX && b.y == v.curY) continue;
                bool blend = nextStep && !((KombatSim.IsWarp(b.act) || b.act == "sPort") && b.fired)
                    && CombatKit.TrainingBlend(elapsed, KombatSim.StepMs, b.x - v.curX, b.y - v.curY);
                v.prevX = blend ? v.curX : b.x; v.prevY = blend ? v.curY : b.y;
                v.curX = b.x; v.curY = b.y;
            }
            acc = 0f;
            bool first = !built;
            built = true;
            if (first) { ResetViews(); hud.SetControlsVisible(ControlsVisible && phase == Phase.Play); }
            RoomEvents(snap.events);
            if (snap.done) Finish();
        }

        /// <summary>Taps the room has counted leave the list; the time until then measures the delay.</summary>
        void Acknowledge(SnapFighter mine)
        {
            if (baseA < 0) { baseA = mine.usedA - sentA; baseB = mine.usedB - sentB; baseN = mine.usedN - sentN; }
            float now = Time.unscaledTime;
            taps.RemoveAll(t =>
            {
                int done = t.kind == "a" ? mine.usedA - baseA : t.kind == "b" ? mine.usedB - baseB : mine.usedN - baseN;
                if (t.number > done) return now - t.at > 1.5f;
                lead = Mathf.Lerp(lead, Mathf.Clamp(now - t.at, 0.03f, 0.4f), 0.3f);
                return true;
            });
        }

        static string Opt(string v) => string.IsNullOrEmpty(v) ? null : v;

        void Load(Snap snap)
        {
            for (int i = 0; i < sim.players.Count; i++)
            {
                var f = snap.fighters[i]; var b = sim.players[i];
                b.faction = f.faction ?? "";
                b.x = f.x; b.y = f.y; b.vx = f.vx; b.vy = f.vy; b.face = f.face < 0 ? -1 : 1;
                b.ground = f.ground; b.crouch = f.crouch; b.guard = f.guard; b.airUsed = f.airUsed;
                b.hp = f.hp; b.rounds = f.rounds; b.meter = f.meter; b.dealt = f.dealt; b.fatality = f.fatality; b.comeback = f.comeback;
                b.gassed = f.gassed; b.dazedUntil = f.dazedUntil; b.gasSafeUntil = f.gasSafeUntil; b.noBreak = f.noBreak; b.force = f.force > 0 ? f.force : 1;
                b.act = f.act ?? ""; b.actAt = f.actAt; b.boost = f.boost; b.blockAt = f.blockAt; b.stun = f.stun ?? ""; b.stunUntil = f.stunUntil; b.invUntil = f.invUntil;
                b.combo = f.combo; b.juggle = f.juggle; b.hurtAt = f.hurtAt;
                b.hitIds = f.hitIds != null ? f.hitIds.ToList() : new List<string>();
                b.landed = f.landed; b.blocked = f.blocked; b.fired = f.fired;
                b.hist = f.hist != null ? f.hist.Select(h => new KombatDirAt { d = h.d, at = h.at }).ToList() : new List<KombatDirAt>();
                b.dir = f.dir;
                b.queue = f.queue != null ? f.queue.Select(q => new KombatQueued { k = q.k, x = q.x, y = q.y, at = q.at, boost = q.boost }).ToList() : new List<KombatQueued>();
                sim.gone[i] = f.gone;
            }
            sim.shots = (snap.shots ?? new SnapShot[0]).Select(s => new KombatShot { id = s.id, kind = s.kind, owner = s.owner, x = s.x, y = s.y, vx = s.vx, born = s.born, boost = s.boost }).ToList();
            sim.time = snap.time; sim.phase = snap.phase ?? "select"; sim.phaseAt = snap.phaseAt; sim.round = snap.round; sim.roundStart = snap.roundStart;
            sim.roundWinner = snap.roundWinner ?? ""; sim.roundEnd = Opt(snap.roundEnd); sim.flawless = snap.flawless;
            sim.nextId = snap.nextId; sim.winner = Opt(snap.winner); sim.loser = Opt(snap.loser); sim.finisher = snap.finisher ?? ""; sim.fatality = Opt(snap.fatality);
            sim.decided = snap.decided; sim.done = snap.done;
            sim.events.Clear();
        }

        /// <summary>Runs the loaded snapshot ahead: own stick and uncounted taps as they happened, the opponent holds its stance.</summary>
        void Predict(Snap snap)
        {
            for (int i = 0; i < sim.players.Count; i++)
            {
                if (i == me) continue;
                var b = sim.players[i];
                double run = b.ground && b.act == "" && Math.Abs(b.vx) > 0.5 ? Math.Sign(b.vx) : 0;
                sim.inputs[i] = new KombatInput { x = run, y = b.crouch ? 1 : 0, ha = b.guard };
            }
            int steps = phase == Phase.Play && !snap.done && me >= 0 ? Mathf.Clamp(Mathf.RoundToInt(lead / StepTime), 0, 8) : 0;
            float now = Time.unscaledTime;
            var pending = new List<Tap>(taps);
            for (int k = 1; k <= steps; k++)
            {
                float at = now - (steps - k) * StepTime;
                foreach (var t in pending.Where(t => t.at <= at).ToList())
                {
                    sim.inputs[me] = new KombatInput { x = t.x, y = t.y, ha = t.ha, hb = t.hb };
                    sim.Press(me, t.kind, t.value);
                    pending.Remove(t);
                }
                sim.inputs[me] = InputAt(at);
                sim.Advance();
            }
            // Taps newer than the last step (or no lead yet) wait in the queue for the next step.
            foreach (var t in pending) { sim.inputs[me] = new KombatInput { x = t.x, y = t.y, ha = t.ha, hb = t.hb }; sim.Press(me, t.kind, t.value); }
            sim.events.Clear();
            if (me >= 0 && inputLog.Count > 0) sim.inputs[me] = inputLog[inputLog.Count - 1].input;
        }

        void RoomEvents(OnlineEvent[] events)
        {
            if (events == null) return;
            // The first snapshot only sets the mark: nothing from before this device joined is replayed.
            if (lastEvent < 0) { lastEvent = events.Length > 0 ? events.Max(e => e.seq) : 0; return; }
            foreach (var e in events.OrderBy(e => e.seq))
            {
                if (e.seq <= lastEvent) continue;
                lastEvent = e.seq;
                var hit = e.hit;
                OnEvent(e.kind, e.text, (e.ids ?? new string[0]).Select(Seat).ToArray(),
                    hit == null || string.IsNullOrEmpty(hit.cls) ? null :
                    new KombatImpact { by = hit.by, move = hit.move, cls = hit.cls, x = hit.x, y = hit.y });
            }
        }

        public void OnAim(Vector2 aim) { }
        public void OnTurn(float delta) { }
    }
}

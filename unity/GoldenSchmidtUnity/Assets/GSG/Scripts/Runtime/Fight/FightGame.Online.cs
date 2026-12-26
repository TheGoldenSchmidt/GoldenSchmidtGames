using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace GSG.Fight
{
    /// <summary>
    /// Online (<c>?spiel=online</c>): the room computes the match, every snapshot (shared/matches/
    /// schulterkampf.ts via src/unityMatch.ts) is loaded into <see cref="FightSim"/> and then run
    /// ahead by the measured delay with the own recent stick and the taps the room has not counted
    /// yet; the other fighters keep their running direction. So the own fighter answers at once and
    /// everyone moves smoothly between snapshots; hits, K.o.s and items come from the room alone
    /// (predicted ones are overwritten by the next snapshot, corrections fade out).
    /// </summary>
    public partial class FightGame
    {
        [Serializable] class SnapQueued { public string k; public double x, y, at; }
        [Serializable] class SnapFighter
        {
            public string id, faction, act, weapon, lastHitBy;
            public double x, y, vx, vy, dmg, actAt, power, hitUntil, invUntil, dodgeAt, dropUntil, downAt, ledgeAt, ledgeBlock, shield, lastHitAt, respawnAt, outAt;
            public int face, lives, kos, falls, dealt, ground, airJumps, ledge, ammo, mags, usedA, usedB, usedN;
            public bool upUsed, sideUsed, airDodged, helpless, tumble, ledgeInv, fired, gone;
            public string[] hitIds; public SnapQueued[] queue;
        }
        [Serializable] class SnapItem { public int id, ammo, mags; public string kind; public double x, y, vy, until; public bool ground; }
        [Serializable] class SnapShot { public int id, ammo, mags; public string kind, item, owner; public double x, y, vx, vy, born, landed; }
        [Serializable] class Snap
        {
            public double time, endAt, limit; public int lives, nextId; public bool training, done, decided; public string winner;
            public SnapFighter[] fighters; public SnapItem[] items; public SnapShot[] shots; public OnlineEvent[] events;
        }

        class Tap { public float at; public string kind; public int value, number; public double x, y; }

        readonly List<(float at, FightInput input)> inputLog = new();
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
            MatchBridge.Input((float)input.x, (float)input.y, 0f, 0f, false, input.hb);
            sim.inputs[me] = input;
            if (hud.Pressed("a")) Send("a", 0, input);
            if (hud.Pressed("b")) Send("b", 0, input);
            if (hud.Pressed("j")) Send("n", 1, input);
            if (hud.Pressed("d")) Send("n", 2, input);
            if (hud.Pressed("t")) Send("n", 3, input);
        }

        /// <summary>A tap to the room (after the current stick, which the rules read at the tap) and at once to the prediction.</summary>
        void Send(string kind, int value, FightInput input)
        {
            MatchBridge.Input((float)input.x, (float)input.y, 0f, 0f, false, input.hb, now: true);
            if (kind == "n") MatchBridge.Command(value); else MatchBridge.Press(kind);
            if (training) return;
            int number = kind == "a" ? ++sentA : kind == "b" ? ++sentB : ++sentN;
            taps.Add(new Tap { at = Time.unscaledTime, kind = kind, value = value, number = number, x = input.x, y = input.y });
            sim.Press(me, kind, value);
        }

        FightInput InputAt(float at)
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
            double minutes = Math.Max(0.5, (snap.limit / 1000.0 - 2) / 60.0);
            if (!built || sim.lives != snap.lives || Math.Abs(sim.seconds - (minutes * 60 + 2)) > 0.5) NewSim(snap.lives, minutes);
            if (snap.training && snap.time < sim.time)
            {
                lastEvent = -1;
                combo = new FightCombo(ids.Length, me < 0 ? null : ids[me]);
            }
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
                var at = W(b.x, b.y + Half);
                var jump = (Vector2)(drawn[i] - at);
                // Keep the picture continuous: the difference fades out (not across returns or big jumps).
                v.offset = !training && built && v.shown && jump.magnitude < 2.5f ? jump : Vector2.zero;
                if (nextStep && elapsed == 0 && b.x == v.curX && b.y == v.curY) continue;
                bool blend = nextStep && v.shown
                    && CombatKit.TrainingBlend(elapsed, FightSim.StepMs, b.x - v.curX, b.y - v.curY);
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

        void Load(Snap snap)
        {
            for (int i = 0; i < sim.players.Count; i++)
            {
                var f = snap.fighters[i]; var b = sim.players[i];
                b.faction = FightSim.Acts.ContainsKey(f.faction ?? "") ? f.faction : "garde";
                b.x = f.x; b.y = f.y; b.vx = f.vx; b.vy = f.vy; b.face = f.face < 0 ? -1 : 1; b.dmg = f.dmg;
                b.lives = f.lives; b.kos = f.kos; b.falls = f.falls; b.dealt = f.dealt; b.ground = f.ground;
                b.airJumps = f.airJumps; b.upUsed = f.upUsed; b.sideUsed = f.sideUsed; b.airDodged = f.airDodged; b.helpless = f.helpless;
                b.act = f.act ?? ""; b.actAt = f.actAt; b.power = f.power; b.hitUntil = f.hitUntil; b.tumble = f.tumble;
                b.invUntil = f.invUntil; b.dodgeAt = f.dodgeAt; b.dropUntil = f.dropUntil; b.downAt = f.downAt;
                b.ledge = f.ledge; b.ledgeAt = f.ledgeAt; b.ledgeBlock = f.ledgeBlock; b.ledgeInv = f.ledgeInv; b.shield = f.shield;
                b.weapon = f.weapon ?? ""; b.ammo = f.ammo; b.mags = f.mags; b.lastHitBy = f.lastHitBy ?? ""; b.lastHitAt = f.lastHitAt;
                b.respawnAt = f.respawnAt; b.outAt = f.outAt; b.fired = f.fired;
                b.hitIds = f.hitIds != null ? f.hitIds.ToList() : new List<string>();
                b.queue = f.queue != null ? f.queue.Select(q => new Queued { k = q.k, x = q.x, y = q.y, at = q.at }).ToList() : new List<Queued>();
                sim.gone[i] = f.gone;
            }
            sim.items = (snap.items ?? new SnapItem[0]).Select(t => new FightItem { id = t.id, kind = t.kind, x = t.x, y = t.y, vy = t.vy, ground = t.ground, until = t.until, ammo = t.ammo, mags = t.mags }).ToList();
            sim.shots = (snap.shots ?? new SnapShot[0]).Select(t => new FightShot { id = t.id, kind = t.kind, item = t.item ?? "", owner = t.owner, x = t.x, y = t.y, vx = t.vx, vy = t.vy, born = t.born, landed = t.landed, ammo = t.ammo, mags = t.mags }).ToList();
            sim.time = snap.time; sim.endAt = snap.endAt; sim.nextId = snap.nextId; sim.decided = snap.decided; sim.done = snap.done;
            sim.winner = string.IsNullOrEmpty(snap.winner) ? null : snap.winner;
            // Items appear only from the room (no guessed ones in the prediction).
            sim.nextItem = double.MaxValue;
            sim.events.Clear();
        }

        /// <summary>Runs the loaded snapshot ahead: own stick and uncounted taps as they happened, the others keep running.</summary>
        void Predict(Snap snap)
        {
            for (int i = 0; i < sim.players.Count; i++)
            {
                if (i == me) continue;
                var b = sim.players[i];
                double run = b.ground >= 0 ? b.vx / 7.0 : b.vx / 6.0;
                sim.inputs[i] = new FightInput { x = Math.Abs(run) > 0.3 ? Math.Max(-1, Math.Min(1, run)) : 0, y = 0, hb = b.act == "charge" };
            }
            int steps = phase == Phase.Play && !snap.done && me >= 0 ? Mathf.Clamp(Mathf.RoundToInt(lead / StepTime), 0, 8) : 0;
            float now = Time.unscaledTime;
            var pending = new List<Tap>(taps);
            for (int k = 1; k <= steps; k++)
            {
                float at = now - (steps - k) * StepTime;
                foreach (var t in pending.Where(t => t.at <= at).ToList())
                {
                    sim.inputs[me] = new FightInput { x = t.x, y = t.y, hb = InputAt(t.at).hb };
                    sim.Press(me, t.kind, t.value);
                    pending.Remove(t);
                }
                sim.inputs[me] = InputAt(at);
                sim.Advance();
            }
            // Taps newer than the last step (or no lead yet) wait in the queue for the next step.
            foreach (var t in pending) { sim.inputs[me] = new FightInput { x = t.x, y = t.y, hb = InputAt(t.at).hb }; sim.Press(me, t.kind, t.value); }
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
                OnEvent(e.at, e.kind, e.text, (e.ids ?? new string[0]).Select(Seat).ToArray(), HitInfo.Of(e.hit));
            }
        }

        public void OnAim(Vector2 aim) { }
        public void OnTurn(float delta) { }
    }
}

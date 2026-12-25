using System.Collections.Generic;
using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// GoldenSchmidts Tricky Tracks with the room: everybody starts at the same time and drives the track once, the others are
    /// see-through and cannot be touched. The time of the own run decides.
    /// </summary>
    public partial class TrickyGame
    {
        const int Down = 1, Slides = 2, Turbo = 4, Done = 8;
        sealed class Rival { public RaceGuest guest = new(); public RaceVehicle car; public System.Numerics.Vector3 pos, fwd = System.Numerics.Vector3.UnitZ, up = System.Numerics.Vector3.UnitY; public float time; }
        readonly List<Rival> rivals = new();

        float Way => run.car.body.s - track.start;

        void JoinRivals()
        {
            names = new RaceNames(face);
            if (duel != null) MatchBridge.Post(JsonUtility.ToJson(new RaceLap { time = duel.lap }));
            for (int i = 1; i < seats.Count; i++)
            {
                var r = new Rival { car = duel != null ? BuildCar(seats[i], seats[i].Color, Palette.Paper) : RaceGarage.Arrow(world, seats[i].Color, Palette.Paper, true), time = KnownTime(i) };
                r.car.name = "Auto " + seats[i].name; r.car.gameObject.SetActive(false); rivals.Add(r); names.Add(seats[i], r.car.transform);
            }
            if (duel == null && KnownTime(0) > 0f) { run.finished = true; run.result = KnownTime(0); hud.SetControlsVisible(false); }
            JoinRoom();
        }

        protected override void Resume(RaceRows last)
        {
            Hear(last.rows, null, 0f);
            for (int at = 0; at + RaceGuest.Fields <= last.rows.Length; at += RaceGuest.Fields) if ((int)last.rows[at] == roomSeats[0]) resumeAt = last.rows[at + 13];
        }
        float resumeAt;

        void AdvanceOnline(float dt)
        {
            if (resumeAt > 0f && !run.finished) { run.Resume(resumeAt, Mathf.Max(0f, RaceClock)); Remember(); chase.Snap(); }
            resumeAt = 0f;
            // A phone that hung loses the time: the clock of the room went on.
            float real = Time.unscaledDeltaTime;
            if (real > 0.35f) run.Skip((int)((real - dt) / TrickyRun.Dt));
            Advance(dt);
            if (run.finished) TellGoal(0, run.result);
            TellRoom();
        }

        protected override void Report(List<float> rows, List<float> events)
        {
            var c = run.car;
            int state = (c.body.grounded ? Down : 0) | (c.drifting ? Slides : 0) | (c.turbo > 0f ? Turbo : 0) | (run.finished ? Done : 0);
            RaceGuest.Write(rows, roomSeats[0], c.body.pos, c.body.vel * tempo, c.fwd, c.up, Way, state, c.steer, duel != null ? duel.fuel[duel.turn] : 0f, run.finished || duel != null ? run.Time : 0f);
        }

        protected override void Hear(float[] rows, float[] events, float late)
        {
            for (int at = 0; rows != null && at + RaceGuest.Fields <= rows.Length; at += RaceGuest.Fields)
            {
                int i = System.Array.IndexOf(roomSeats, (int)rows[at]) - 1;
                if (i < 0) continue;
                var r = rivals[i]; bool first = !r.guest.known;
                r.guest.Take(rows, at, late);
                if (first) { r.pos = r.guest.pos; r.fwd = r.guest.fwd; r.up = r.guest.up; }
                if ((r.guest.state & Done) != 0 && r.guest.extra > 0f) r.time = r.guest.extra;
            }
        }

        void DrawRivals(float dt)
        {
            if (dt <= 0f) return;
            foreach (var r in rivals)
            {
                var g = r.guest;
                if (g.known) g.Step(dt, ref r.pos, ref r.fwd, ref r.up);
                // Never inside the own car: too close and it disappears.
                bool on = g.known && !g.Away && (duel != null ? r == Shown : (r.pos.U() - car.transform.position).sqrMagnitude > 3.2f * 3.2f);
                if (r.car.gameObject.activeSelf != on) r.car.gameObject.SetActive(on);
                if (!on) continue;
                r.car.transform.SetPositionAndRotation(r.pos.U(), Quaternion.LookRotation(r.fwd.U(), r.up.U()));
                r.car.Animate(g.vel.Length(), g.steer, 0f, 0f, dt);
            }
            names?.Tick(chase.view, 1.7f, phase == Phase.Play && duel == null);
        }

        int Place()
        {
            int place = 1;
            foreach (var r in rivals) if (r.time > 0f ? !run.finished || r.time < run.result : !run.finished && r.guest.known && r.guest.Way > Way) place++;
            return place;
        }
    }
}

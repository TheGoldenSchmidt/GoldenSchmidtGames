using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// A vehicle that another phone drives. Its reports arrive some fifteen times a second; in between it rolls on
    /// with its last speed, so everybody sees the others where they are now and not where they were.
    /// One report is a row of <see cref="Fields"/> numbers: seat, place, speed, nose, roof, way, state, steering,
    /// lean and one number for the moment (coins or the seconds of a rescue).
    /// </summary>
    public sealed class RaceGuest
    {
        public const int Fields = 18;
        /// <summary>Seconds without a report until the vehicle disappears.</summary>
        public const float Gone = 4f;
        public Vector3 pos, vel, fwd = Vector3.UnitZ, up = Vector3.UnitY;
        public float way, steer, lean, extra, age;
        public int state;
        public bool known;
        public bool Away => age > Gone;

        /// <param name="late">Seconds since the other phone wrote this.</param>
        public void Take(IReadOnlyList<float> rows, int at, float late)
        {
            Vector3 V(int i) => new(rows[at + i], rows[at + i + 1], rows[at + i + 2]);
            pos = V(1); vel = V(4);
            var nose = V(7); var roof = V(10);
            if (nose.LengthSquared() > 0.1f) fwd = Vector3.Normalize(nose);
            if (roof.LengthSquared() > 0.1f) up = Vector3.Normalize(roof);
            way = rows[at + 13]; state = (int)rows[at + 14]; steer = rows[at + 15]; lean = rows[at + 16]; extra = rows[at + 17];
            age = Math.Clamp(late, 0f, 0.5f); known = true;
        }

        public static void Write(List<float> rows, int seat, Vector3 pos, Vector3 vel, Vector3 fwd, Vector3 up, float way, int state, float steer, float lean, float extra)
        {
            rows.Add(seat);
            foreach (var v in new[] { pos, vel, fwd, up }) { rows.Add(v.X); rows.Add(v.Y); rows.Add(v.Z); }
            rows.Add(way); rows.Add(state); rows.Add(steer); rows.Add(lean); rows.Add(extra);
        }

        /// <summary>How far the last report is carried on: short enough that nobody leaves the road in a bend.</summary>
        float Ahead => Math.Min(age, 0.4f);
        public float Way => way + vel.Length() * Ahead;

        /// <summary>Rolls on and draws the shown vehicle softly to where it has to be.</summary>
        public void Step(float dt, ref Vector3 at, ref Vector3 nose, ref Vector3 roof)
        {
            age += dt;
            var want = pos + vel * Ahead;
            if (age < 0.4f) at += vel * dt;
            var off = want - at;
            at = off.LengthSquared() > 81f ? want : at + off * (1f - MathF.Exp(-10f * dt));
            nose = Vector3.Normalize(Vector3.Lerp(nose, fwd, 1f - MathF.Exp(-14f * dt)) + fwd * 1e-3f);
            roof = Vector3.Normalize(Vector3.Lerp(roof, up, 1f - MathF.Exp(-14f * dt)) + up * 1e-3f);
        }
    }
}

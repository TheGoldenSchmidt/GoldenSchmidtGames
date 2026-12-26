using System;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>What the player (touch or gamepad) or a bot wants in this step.</summary>
    public struct RaceInput
    {
        /// <summary>−1 left … 1 right.</summary>
        public float steer;
        public bool gas, brake;
        /// <summary>Kart: hop and drift button held; GoldenSchmidts Tricky Tracks uses the brake.</summary>
        public bool drift;
        /// <summary>Kart: item button went down in this step; <c>back</c> aims behind.</summary>
        public bool item, back;
    }

    /// <summary>
    /// The contact between a vehicle and the track, shared by both games: gravity, landing, crests that lift off
    /// at speed, barriers and falling off. The driving models only change <see cref="vel"/> before each step.
    /// </summary>
    public sealed class RaceBody
    {
        public Vector3 pos, vel;
        public float s, lat, height, airTime;
        public bool grounded;
        public Spot spot;
        /// <summary>Set for one step: impact speed on landing and against a barrier (sign = side).</summary>
        public float landed, bumped;
        /// <summary>Side of the barrier the body leans on in this step (0 = none).</summary>
        public float touch;
        /// <summary>Accelerations: gravity, and how hard the body still sucks onto a road that falls away.</summary>
        public float gravity = 26f, stick = 16f;
        /// <summary>Half the vehicle width and the share of speed kept across a barrier hit.</summary>
        public float radius = 0.9f, bounce = 0.25f;
        const float BarrierHeight = 2.2f;

        public void Place(RaceTrack track, float at, float side, float speed)
        {
            s = track.Wrap(at);
            spot = track.At(s);
            pos = spot.pos + spot.right * side;
            vel = spot.fwd * speed;
            spot = track.Locate(pos, ref s);
            lat = side; height = 0f; grounded = true; airTime = 0f; landed = bumped = 0f;
        }

        public void Step(RaceTrack track, float dt)
        {
            landed = bumped = touch = 0f;
            float before = height;
            bool was = grounded;
            // A magnetic road pulls towards itself, wherever it leads.
            bool magnet = (spot.effect & Effect.Magnet) != 0 && height < 3f;
            if (magnet) vel -= spot.up * (gravity * dt); else vel.Y -= gravity * dt;
            float hold = magnet ? 400f : stick;
            pos += vel * dt;
            spot = track.Locate(pos, ref s);
            lat = spot.lat; height = spot.height;

            // Barriers at the outer ends of the shoulders.
            float right = spot.half + spot.shoulderR - radius, left = -spot.half - spot.shoulderL + radius;
            if (spot.ground != Ground.None && height < BarrierHeight && height > -1.2f)
            {
                if (spot.wallR && lat > right - 0.08f) touch = 1f; else if (spot.wallL && lat < left + 0.08f) touch = -1f;
                if (spot.wallR && lat > right) Hit(right, 1f);
                else if (spot.wallL && lat < left) Hit(left, -1f);
                foreach (var f in track.forks)
                {
                    float d = track.Ahead(f.s, s);
                    if (d <= 0f || d >= f.length) continue;
                    float side = lat >= f.lat ? 1f : -1f, edge = (f.half + radius) * f.Half(d) / f.half;
                    if ((lat - f.lat) * side >= edge) continue;
                    touch = -side;
                    Hit(f.lat + side * edge, -side);
                }
            }

            var n = spot.up;
            float leave = Vector3.Dot(vel, n);
            if (spot.onGround && height <= 0f && before > -0.7f)
            {
                if (!was && leave < -2.5f) landed = -leave;
                pos -= n * height;
                if (leave < 0f) vel -= n * leave;
                Down();
            }
            else if (spot.onGround && was && height < 0.5f && leave <= hold * dt)
            {
                // The road falls away gently: stay on it.
                pos -= n * height;
                vel -= n * leave;
                Down();
            }
            else
            {
                if (was && spot.onGround) vel -= n * Math.Min(leave, hold * dt);
                grounded = false;
                airTime += dt;
            }
        }

        void Down() { height = 0f; grounded = true; airTime = 0f; }

        void Hit(float limit, float side)
        {
            pos -= spot.right * (lat - limit);
            lat = limit;
            float into = Vector3.Dot(vel, spot.right) * side;
            if (into <= 0f) return;
            vel -= spot.right * (into * side * (1f + bounce));
            bumped = into * side;
        }

        /// <summary>
        /// Turns a nose that digs into the barrier along the track, so that nobody gets stuck with the gas held;
        /// head-on it goes the way of the race, only a clear look back stays backwards.
        /// </summary>
        public Vector3 Slide(Vector3 nose, float rate)
        {
            if (touch == 0f || Vector3.Dot(nose, spot.right) * touch < 0.02f) return nose;
            var along = Vector3.Dot(nose, spot.fwd) < -0.5f ? -spot.fwd : spot.fwd;
            float angle = MathF.Atan2(Vector3.Dot(spot.up, Vector3.Cross(nose, along)), Vector3.Dot(nose, along));
            return Rotate(nose, spot.up, Math.Clamp(angle, -rate, rate));
        }

        /// <summary>Fallen beside or below the track.</summary>
        public bool Lost(RaceTrack track) => !grounded && (pos.Y < track.killY || height < -9f || (airTime > 0.6f && height < -4f));

        public static Vector3 Rotate(Vector3 v, Vector3 axis, float angle)
        {
            float c = MathF.Cos(angle), s = MathF.Sin(angle);
            return v * c + Vector3.Cross(axis, v) * s + axis * (Vector3.Dot(axis, v) * (1f - c));
        }

        public static Vector3 Flatten(Vector3 v, Vector3 n, Vector3 fallback)
        {
            v -= n * Vector3.Dot(v, n);
            float l = v.Length();
            return l > 1e-4f ? v / l : fallback;
        }
    }

    /// <summary>Small deterministic random source (same results in Unity, WebGL and the .NET test).</summary>
    public sealed class RaceRandom
    {
        uint state;
        public RaceRandom(uint seed) { state = seed == 0 ? 0x9E3779B9u : seed; }
        public uint Next() { state ^= state << 13; state ^= state >> 17; state ^= state << 5; return state; }
        public float Value() => (Next() & 0xFFFFFF) / 16777216f;
        public float Range(float a, float b) => a + (b - a) * Value();
        public int Range(int a, int b) => a + (int)(Value() * (b - a));
    }
}

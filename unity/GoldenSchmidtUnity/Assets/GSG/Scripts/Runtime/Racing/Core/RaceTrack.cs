using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>What lies under the wheels; None = a gap to jump over.</summary>
    public enum Ground : byte { None, Road, Dirt, Ice }

    /// <summary>What a stretch does to everybody who drives through it.</summary>
    [Flags]
    public enum Effect : byte { None = 0, EngineOff = 1, Cockpit = 2, SlowMotion = 4, Magnet = 8, Cannon = 16, Glider = 32 }

    /// <summary>
    /// The kit both games choose from (docs/minigames/rennspiele-bauteile.md). A track lists its parts itself:
    /// the menu shows them and the test checks that every part of a game is used somewhere.
    /// </summary>
    public enum Part : byte
    {
        Jump, Loop, Roll, Magnet,
        Boost, SuperBoost, EngineOff, Cockpit, SlowMotion, Ice, Dirt, Waves, SteepWall,
        TurboPad, LuckField, Trampoline, Cannon, Glider, Belt, Hammer, Barrels, Fork
    }

    /// <summary>A part that covers a length of road.</summary>
    public struct Stretch { public Part part; public float s, length; public float End => s + length; }

    /// <summary>One metre of track: the frame of the surface and what borders it.</summary>
    public struct TrackSample
    {
        public Vector3 pos, fwd, right, up;
        /// <summary>Half the road width; the shoulders (slow grass) lie outside.</summary>
        public float half, shoulderL, shoulderR;
        /// <summary>A barrier stands at the outer end of the shoulder; without one the kart falls.</summary>
        public bool wallL, wallR;
        public Ground ground;
        /// <summary>Signed curvature in the road plane (1/m, right turn positive).</summary>
        public float curve;
        /// <summary>The track stands free (pillars, no terrain below).</summary>
        public bool bridge;
        /// <summary>Scenery tag of the piece this sample belongs to.</summary>
        public byte zone;
        public Effect effect;
    }

    public struct Pad { public float s, length, lat, half; public bool super; }
    public struct ItemRow { public float s; public float[] lats; }
    public struct Coin { public float s, lat; }
    /// <summary>A forge hammer over part of the road: slams once per period, offset by its phase.</summary>
    public struct Hammer { public float s, lat, half, period, phase; }
    /// <summary>Barrels that roll across the road and back; <c>phase</c> 0 … 1.</summary>
    public struct Barrel
    {
        public float s, from, to, radius, period, phase;
        public float At(float clock) => from + (to - from) * (0.5f - 0.5f * MathF.Cos((clock / period + phase) * MathF.PI * 2f));
    }
    /// <summary>A lane that carries everybody along (push in m/s, negative = against the race).</summary>
    public struct Belt { public float s, length, lat, half, push; }
    /// <summary>A drum that throws karts up; <c>power</c> is the speed upwards.</summary>
    public struct Trampoline { public float s, lat, half, power; }
    public enum LuckFace : byte { Turbo, Coins, Item, Blank }
    /// <summary>A field whose face changes every beat; whoever drives over it gets what it shows.</summary>
    public struct LuckField
    {
        public const float Beat = 0.9f;
        public float s, length, lat, half; public int phase;
        public LuckFace At(float clock) => (LuckFace)(((int)MathF.Floor(clock / Beat) + phase) & 3);
    }
    /// <summary>An island that splits the road; it starts and ends in a wedge, so nobody hits it head-on.</summary>
    public struct Fork
    {
        public const float Wedge = 11f;
        public float s, length, lat, half;
        public float Half(float d) => half * Math.Clamp(Math.Min(d, length - d) / Wedge, 0f, 1f);
    }

    /// <summary>A place on the track relative to its surface.</summary>
    public struct Spot
    {
        public float s, lat, height, half, shoulderL, shoulderR, curve;
        public Vector3 pos, fwd, right, up;
        public bool wallL, wallR, onRoad, onGround;
        public Ground ground;
        public byte zone;
        public Effect effect;
    }

    /// <summary>Kurz, Mittel, Lang: how long a race takes, not how many metres the track has.</summary>
    public enum RaceLength { Short, Medium, Long }

    /// <summary>
    /// A sampled race track. Physics, bots, mesh, minimap and scenery all read these samples; it does not
    /// matter whether they come from hand-made pieces, control points or the generator.
    /// Pure C# without UnityEngine: the .NET test drives it without the editor.
    /// </summary>
    public sealed class RaceTrack
    {
        public string name = "";
        /// <summary>Key for best times (built-in name or „zufall-“ and the number) and the world it stands in.</summary>
        public string id = "";
        public int theme;
        /// <summary>How long a race on it takes; <see cref="TrackCheck"/> keeps the limits.</summary>
        public RaceLength size = RaceLength.Medium;
        /// <summary>Laps of a circuit.</summary>
        public int laps = 3;
        public bool closed;
        public TrackSample[] samples = Array.Empty<TrackSample>();
        /// <summary>Exact distance between two samples (close to one metre).</summary>
        public float ds = 1f;
        public float start, finish;
        public readonly List<float> checkpoints = new();
        public readonly List<Pad> pads = new();
        public readonly List<ItemRow> items = new();
        public readonly List<Coin> coins = new();
        public readonly List<Hammer> hammers = new();
        public readonly List<Barrel> barrels = new();
        public readonly List<Belt> belts = new();
        public readonly List<Trampoline> trampolines = new();
        public readonly List<LuckField> lucks = new();
        public readonly List<Fork> forks = new();
        /// <summary>Loops, rolls, jumps and the stretches with an effect, in the order of the track.</summary>
        public readonly List<Stretch> stretches = new();
        /// <summary>Below this height everything counts as fallen.</summary>
        public float killY = -40f;

        public int Count => samples.Length;
        public float Length => closed ? samples.Length * ds : (samples.Length - 1) * ds;

        public float Wrap(float s)
        {
            float l = Length;
            if (!closed) return Math.Clamp(s, 0f, l);
            s %= l;
            return s < 0f ? s + l : s;
        }

        /// <summary>Signed way from a to b (the short way round on a circuit).</summary>
        public float Ahead(float a, float b)
        {
            float d = b - a;
            if (!closed) return d;
            float l = Length;
            d %= l;
            if (d > l / 2f) d -= l; else if (d < -l / 2f) d += l;
            return d;
        }

        /// <summary>Every different part on this track.</summary>
        public SortedSet<Part> Parts()
        {
            var all = new SortedSet<Part>();
            foreach (var x in stretches) all.Add(x.part);
            foreach (var p in pads) all.Add(closed ? Part.TurboPad : p.super ? Part.SuperBoost : Part.Boost);
            foreach (var o in samples) { if (o.ground == Ground.Dirt) all.Add(Part.Dirt); else if (o.ground == Ground.Ice) all.Add(Part.Ice); }
            if (hammers.Count > 0) all.Add(Part.Hammer);
            if (barrels.Count > 0) all.Add(Part.Barrels);
            if (belts.Count > 0) all.Add(Part.Belt);
            if (trampolines.Count > 0) all.Add(Part.Trampoline);
            if (lucks.Count > 0) all.Add(Part.LuckField);
            if (forks.Count > 0) all.Add(Part.Fork);
            return all;
        }

        /// <summary>The stretch of this part at s; false when there is none.</summary>
        public bool Find(Part part, float s, out Stretch found)
        {
            foreach (var x in stretches)
            {
                if (x.part != part) continue;
                float d = Ahead(x.s, s);
                if (d < -0.6f || d > x.length + 0.6f) continue;
                found = x;
                return true;
            }
            found = default;
            return false;
        }

        public int Index(float s)
        {
            int i = (int)(Wrap(s) / ds + 0.5f);
            return closed ? i % samples.Length : Math.Min(i, samples.Length - 1);
        }

        /// <summary>The surface frame at s: smooth between the samples so crests and dips have no edges.</summary>
        public Spot At(float s)
        {
            s = Wrap(s);
            float k = s / ds;
            int n = samples.Length, i = Math.Min((int)k, closed ? n - 1 : n - 2), j = closed ? (i + 1) % n : i + 1;
            float t = k - i;
            ref readonly var a = ref samples[i];
            ref readonly var b = ref samples[j];
            float t2 = t * t, t3 = t2 * t;
            // Hermite curve through both positions with the sample directions as tangents.
            var pos = a.pos * (2f * t3 - 3f * t2 + 1f) + a.fwd * (ds * (t3 - 2f * t2 + t)) + b.pos * (3f * t2 - 2f * t3) + b.fwd * (ds * (t3 - t2));
            var up = Vector3.Normalize(Vector3.Lerp(a.up, b.up, t));
            var fwd = Vector3.Lerp(a.fwd, b.fwd, t);
            fwd = Vector3.Normalize(fwd - up * Vector3.Dot(fwd, up));
            ref readonly var near = ref (t < 0.5f ? ref a : ref b);
            return new Spot
            {
                s = s, pos = pos, fwd = fwd, up = up, right = Vector3.Cross(up, fwd),
                half = a.half + (b.half - a.half) * t,
                shoulderL = a.shoulderL + (b.shoulderL - a.shoulderL) * t, shoulderR = a.shoulderR + (b.shoulderR - a.shoulderR) * t,
                curve = a.curve + (b.curve - a.curve) * t,
                wallL = near.wallL, wallR = near.wallR, ground = near.ground, zone = near.zone, effect = near.effect
            };
        }

        /// <summary>Projects a point onto the track near <paramref name="s"/> (updated); works on bridges and in loops because it only looks around.</summary>
        public Spot Locate(Vector3 p, ref float s)
        {
            Spot spot = At(s);
            for (int i = 0; i < 6; i++)
            {
                float d = Vector3.Dot(p - spot.pos, spot.fwd);
                if (MathF.Abs(d) < 0.004f) break;
                float bend = 1f - spot.curve * Vector3.Dot(p - spot.pos, spot.right);
                s = Wrap(s + Math.Clamp(d / Math.Clamp(bend, 0.4f, 1.6f), -4f, 4f));
                spot = At(s);
            }
            var off = p - spot.pos;
            spot.lat = Vector3.Dot(off, spot.right);
            spot.height = Vector3.Dot(off, spot.up);
            spot.onRoad = spot.ground != Ground.None && MathF.Abs(spot.lat) <= spot.half + 0.3f;
            spot.onGround = spot.ground != Ground.None && spot.lat >= -spot.half - spot.shoulderL && spot.lat <= spot.half + spot.shoulderR;
            return spot;
        }

        public Vector3 Point(float s, float lat, float height = 0f)
        {
            var a = At(s);
            return a.pos + a.right * lat + a.up * height;
        }

        /// <summary>Mean signed curvature between two distances ahead.</summary>
        public float CurveAhead(float s, float from, float to)
        {
            float sum = 0f; int n = 0;
            for (float d = from; d <= to; d += 2f) { sum += samples[Index(s + d)].curve; n++; }
            return n == 0 ? 0f : sum / n;
        }

        /// <summary>
        /// Places where two far apart stretches come too close to each other (road through road, or not enough
        /// headroom): the check every hand-made and every generated track has to pass.
        /// </summary>
        public List<(float a, float b, float gap)> Collisions(float headroom = 6f, float margin = 1.5f)
        {
            var found = new List<(float, float, float)>();
            float last = -100f;
            for (int i = 0; i < samples.Length; i += 2)
                for (int j = i + 40; j < samples.Length; j += 2)
                {
                    if (closed && samples.Length - j + i < 40) continue;
                    ref readonly var a = ref samples[i]; ref readonly var b = ref samples[j];
                    var d = b.pos - a.pos;
                    float up = MathF.Abs(d.Y);
                    if (up > headroom) continue;
                    float flat = MathF.Sqrt(d.X * d.X + d.Z * d.Z);
                    float need = a.half + b.half + margin + (d.X * a.right.X + d.Z * a.right.Z > 0f ? a.shoulderR : a.shoulderL)
                        + (d.X * b.right.X + d.Z * b.right.Z > 0f ? b.shoulderL : b.shoulderR);
                    if (flat < need && i * ds - last > 12f) { found.Add((i * ds, j * ds, flat - need)); last = i * ds; }
                }
            return found;
        }
    }
}

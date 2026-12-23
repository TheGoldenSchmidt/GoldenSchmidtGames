using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// Makes a <see cref="RaceTrack"/> from a chain of pieces (start to finish, with ramps, gaps, steep walls and
    /// loops) or from a ring of control points (circuit). Pieces only bend, climb and tilt; the builder smooths
    /// bank and width over their joints, so any order of pieces fits together. A generator only has to choose them.
    /// </summary>
    public sealed class TrackBuilder
    {
        struct Raw
        {
            public Vector3 pos, up;
            public float bank, half, shoulderL, shoulderR;
            public bool wallL, wallR, bridge, loop;
            public Ground ground;
            public byte zone;
        }

        const float Fine = 0.25f;
        readonly List<Raw> raw = new();
        Vector3 pos;
        float yaw, slope;
        Raw pen = new() { half = 7f, wallL = true, wallR = true, ground = Ground.Road, bridge = true };
        /// <summary>Features by raw index, turned into distances when the track is finished.</summary>
        readonly List<(int at, Action<RaceTrack, float> add)> marks = new();
        readonly List<int> joints = new();

        public TrackBuilder(Vector3 at, float yawDegrees) { pos = at; yaw = yawDegrees * MathF.PI / 180f; }

        // ---- pen settings for the pieces that follow -------------------------------------------

        public TrackBuilder Width(float half) { pen.half = half; return this; }
        public TrackBuilder Walls(bool left, bool right) { pen.wallL = left; pen.wallR = right; return this; }
        public TrackBuilder Shoulders(float left, float right) { pen.shoulderL = left; pen.shoulderR = right; return this; }
        public TrackBuilder Surface(Ground ground) { pen.ground = ground; return this; }
        public TrackBuilder Zone(byte zone) { pen.zone = zone; return this; }
        public TrackBuilder Bridge(bool on) { pen.bridge = on; return this; }

        // ---- pieces ------------------------------------------------------------------------------

        /// <summary>Straight on; climbs by <paramref name="climb"/> and leaves with the slope <paramref name="end"/>.</summary>
        public TrackBuilder Straight(float length, float climb = 0f, float end = 0f) => Emit(length, 0f, climb, end, 0f);

        /// <summary>A bend with its narrowest radius in the middle; bank in degrees leans into the turn.</summary>
        public TrackBuilder Curve(float degrees, float radius, float climb = 0f, float bank = 0f, float end = 0f)
        {
            float angle = degrees * MathF.PI / 180f;
            return Emit(MathF.Abs(angle) * radius / (1f - Entry), angle, climb, end, bank * MathF.Sign(degrees));
        }

        /// <summary>Kicker: rises along a widening arc and leaves with its steepest slope.</summary>
        public TrackBuilder Ramp(float length, float rise) => Emit(length, 0f, rise, 2f * rise / length - slope, 0f);

        /// <summary>Nothing to drive on: the track continues <paramref name="drop"/> lower and lands with the slope <paramref name="land"/>.</summary>
        public TrackBuilder Gap(float length, float drop, float land = -0.12f)
        {
            var ground = pen.ground;
            pen.ground = Ground.None;
            Emit(length, 0f, -drop, land, 0f);
            pen.ground = ground;
            slope = land;
            return this;
        }

        /// <summary>A full loop that comes out <paramref name="shift"/> to the side (right positive).</summary>
        public TrackBuilder Loop(float radius, float shift)
        {
            float length = MathF.PI * 2f * radius;
            int n = (int)MathF.Ceiling(length / Fine);
            var f = new Vector3(MathF.Sin(yaw), 0f, MathF.Cos(yaw)); var r = new Vector3(MathF.Cos(yaw), 0f, -MathF.Sin(yaw));
            var from = pos;
            for (int i = 1; i <= n; i++)
            {
                float t = i / (float)n, a = t * MathF.PI * 2f;
                pos = from + f * (MathF.Sin(a) * radius) + Vector3.UnitY * ((1f - MathF.Cos(a)) * radius) + r * (shift * t * t * (3f - 2f * t));
                Push(Vector3.UnitY * MathF.Cos(a) - f * MathF.Sin(a), 0f, true);
            }
            slope = 0f;
            joints.Add(raw.Count);
            return this;
        }

        const float Entry = 0.18f;

        TrackBuilder Emit(float length, float angle, float climb, float end, float bank)
        {
            int n = Math.Max(4, (int)MathF.Ceiling(length / Fine));
            float y0 = pos.Y, m0 = slope * length, m1 = end * length, yaw0 = yaw, step = length / n, x = pos.X, z = pos.Z;
            for (int i = 1; i <= n; i++)
            {
                float t = i / (float)n, t2 = t * t, t3 = t2 * t;
                yaw = yaw0 + angle * Bend(t);
                x += MathF.Sin(yaw) * step; z += MathF.Cos(yaw) * step;
                float y = y0 + m0 * (t3 - 2f * t2 + t) + climb * (3f * t2 - 2f * t3) + m1 * (t3 - t2);
                pos = new Vector3(x, y, z);
                Push(Vector3.UnitY, bank, false);
            }
            yaw = yaw0 + angle;
            slope = end;
            joints.Add(raw.Count);
            return this;
        }

        /// <summary>Share of the turn done at t: the steering eases in and out over <see cref="Entry"/>.</summary>
        static float Bend(float t)
        {
            const float e = Entry;
            float k = 1f / (1f - e);
            if (t < e) return k * t * t / (2f * e);
            if (t > 1f - e) { float u = 1f - t; return 1f - k * u * u / (2f * e); }
            return k * (t - e / 2f);
        }

        void Push(Vector3 up, float bank, bool loop)
        {
            var p = pen;
            p.pos = pos; p.up = up; p.bank = bank * MathF.PI / 180f; p.loop = loop;
            raw.Add(p);
        }

        // ---- features at the pen's place (offset in metres along the track) --------------------

        TrackBuilder Mark(float offset, Action<RaceTrack, float> add) { marks.Add((raw.Count + (int)(offset / Fine), add)); return this; }
        public TrackBuilder Start(float offset = 0f) => Mark(offset, (t, s) => t.start = s);
        public TrackBuilder Finish(float offset = 0f) => Mark(offset, (t, s) => t.finish = s);
        public TrackBuilder Checkpoint(float offset = 0f) => Mark(offset, (t, s) => t.checkpoints.Add(s));
        public TrackBuilder Boost(float offset, bool super = false, float lat = 0f, float half = 3f, float length = 8f) =>
            Mark(offset, (t, s) => t.pads.Add(new Pad { s = s, length = length, lat = lat, half = half, super = super }));

        // ---- circuits from control points --------------------------------------------------------

        /// <summary>
        /// One control point of a circuit. <c>gap</c> cuts the road for so many metres behind the point, with a
        /// kicker of <c>ramp</c> metres height in front of it. Shoulders and barriers hold until the next point.
        /// </summary>
        public struct Node
        {
            public float x, y, z, half, shoulderL, shoulderR, gap, ramp;
            public bool openL, openR, bridge;
            public Ground ground;
            public byte zone;
        }

        /// <summary>
        /// A closed circuit through the nodes. <paramref name="lean"/> is the bank per curvature. Returns the
        /// track and the distance of every node, so features can be placed relative to them.
        /// </summary>
        public static (RaceTrack track, float[] at) Circuit(string name, IReadOnlyList<Node> nodes, float lean = 5f, float maxBank = 14f)
        {
            int n = nodes.Count;
            var b = new TrackBuilder(Vector3.Zero, 0f);
            var at = new int[n];
            Vector3 P(int i) { var q = nodes[((i % n) + n) % n]; return new Vector3(q.x, q.y, q.z); }
            for (int i = 0; i < n; i++)
            {
                at[i] = b.raw.Count;
                Vector3 p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
                float k0 = MathF.Sqrt(Vector3.Distance(p0, p1)), k1 = MathF.Sqrt(Vector3.Distance(p1, p2)), k2 = MathF.Sqrt(Vector3.Distance(p2, p3));
                // Centripetal Catmull-Rom as a Hermite curve: no loops or overshoot between uneven points.
                var m1 = (p1 - p0) / k0 - (p2 - p0) / (k0 + k1) + (p2 - p1) / k1;
                var m2 = (p2 - p1) / k1 - (p3 - p1) / (k1 + k2) + (p3 - p2) / k2;
                m1 *= k1; m2 *= k1;
                int steps = Math.Max(4, (int)(Vector3.Distance(p1, p2) / Fine));
                var a = nodes[i]; var c = nodes[(i + 1) % n];
                for (int j = 0; j < steps; j++)
                {
                    float t = j / (float)steps, t2 = t * t, t3 = t2 * t, w = t2 * (3f - 2f * t);
                    b.raw.Add(new Raw
                    {
                        pos = p1 * (2f * t3 - 3f * t2 + 1f) + m1 * (t3 - 2f * t2 + t) + p2 * (3f * t2 - 2f * t3) + m2 * (t3 - t2),
                        up = Vector3.UnitY, half = a.half + (c.half - a.half) * w,
                        shoulderL = a.shoulderL, shoulderR = a.shoulderR, wallL = !a.openL, wallR = !a.openR,
                        ground = a.ground, bridge = a.bridge, zone = a.zone
                    });
                }
            }
            // Kickers and gaps.
            for (int i = 0; i < n; i++)
            {
                if (nodes[i].gap <= 0f) continue;
                const float run = 13f;
                int cut = (int)(nodes[i].gap / Fine), kick = (int)(run / Fine), total = b.raw.Count;
                for (int j = 0; j < kick; j++)
                {
                    int q = ((at[i] - 1 - j) % total + total) % total;
                    var r = b.raw[q]; float u = 1f - j / (float)kick; r.pos.Y += nodes[i].ramp * u * u; b.raw[q] = r;
                }
                for (int j = 0; j < cut; j++) { int q = (at[i] + j) % total; var r = b.raw[q]; r.ground = Ground.None; b.raw[q] = r; }
            }
            var track = b.Build(name, true, lean, maxBank, out var map);
            var s = new float[n];
            for (int i = 0; i < n; i++) s[i] = map(at[i]);
            return (track, s);
        }

        // ---- finishing ---------------------------------------------------------------------------

        public RaceTrack Build(string name) => Build(name, false, 0f, 0f, out _);

        RaceTrack Build(string name, bool closed, float lean, float maxBank, out Func<int, float> distance)
        {
            int m = raw.Count;
            var way = new float[m + 1];
            for (int i = 1; i <= m; i++) way[i] = way[i - 1] + (i < m || closed ? Vector3.Distance(raw[i % m].pos, raw[i - 1].pos) : 0f);
            float length = closed ? way[m] : way[m - 1];
            int n = Math.Max(8, (int)MathF.Round(length)) + (closed ? 0 : 1);
            var t = new RaceTrack { name = name, closed = closed, ds = closed ? length / n : length / (n - 1), samples = new TrackSample[n] };
            var bank = new float[n]; var loop = new bool[n];
            var ups = new Vector3[n];
            int k = 0;
            for (int i = 0; i < n; i++)
            {
                float s = i * t.ds;
                while (k < m - 1 && way[k + 1] < s) k++;
                var a = raw[k]; var b = raw[closed ? (k + 1) % m : Math.Min(k + 1, m - 1)];
                float span = way[Math.Min(k + 1, m)] - way[k], u = span > 1e-5f ? Math.Clamp((s - way[k]) / span, 0f, 1f) : 0f;
                ref var o = ref t.samples[i];
                o.pos = Vector3.Lerp(a.pos, b.pos, u);
                ups[i] = Vector3.Normalize(Vector3.Lerp(a.up, b.up, u));
                bank[i] = a.bank; loop[i] = a.loop;
                o.half = a.half; o.shoulderL = a.shoulderL; o.shoulderR = a.shoulderR;
                o.wallL = a.wallL; o.wallR = a.wallR; o.ground = a.ground; o.bridge = a.bridge; o.zone = a.zone;
            }
            distance = index => way[Math.Clamp(index, 0, m)];

            int Prev(int i) => i > 0 ? i - 1 : closed ? n - 1 : 0;
            int Next(int i) => i < n - 1 ? i + 1 : closed ? 0 : n - 1;
            // Directions; at the lip of a gap only the own side counts, so the kicker keeps its angle.
            for (int i = 0; i < n; i++)
            {
                int p = Prev(i), q = Next(i);
                bool here = t.samples[i].ground != Ground.None;
                if (here && t.samples[p].ground == Ground.None) p = i;
                if (here && t.samples[q].ground == Ground.None) q = i;
                if (p == q) { p = Prev(i); q = Next(i); }
                t.samples[i].fwd = Vector3.Normalize(t.samples[q].pos - t.samples[p].pos);
            }
            for (int i = 0; i < n; i++)
            {
                ref var o = ref t.samples[i];
                o.right = Vector3.Normalize(Vector3.Cross(ups[i], o.fwd));
                o.up = Vector3.Cross(o.fwd, o.right);
            }
            for (int i = 0; i < n; i++)
                t.samples[i].curve = Vector3.Dot(t.samples[Next(i)].fwd - t.samples[Prev(i)].fwd, t.samples[i].right) / (2f * t.ds);
            if (closed)
            {
                Smooth(i => t.samples[i].curve, (i, v) => t.samples[i].curve = v, n, 4, closed);
                for (int i = 0; i < n; i++) bank[i] = Math.Clamp(t.samples[i].curve * lean * 57.3f, -maxBank, maxBank) * MathF.PI / 180f;
            }
            Smooth(i => bank[i], (i, v) => bank[i] = v, n, closed ? 8 : 11, closed);
            Smooth(i => t.samples[i].half, (i, v) => t.samples[i].half = v, n, 7, closed);
            Smooth(i => t.samples[i].shoulderL, (i, v) => t.samples[i].shoulderL = v, n, 7, closed);
            Smooth(i => t.samples[i].shoulderR, (i, v) => t.samples[i].shoulderR = v, n, 7, closed);
            for (int i = 0; i < n; i++)
            {
                ref var o = ref t.samples[i];
                if (loop[i]) bank[i] = 0f;
                float c = MathF.Cos(bank[i]), sn = MathF.Sin(bank[i]);
                var r = o.right; var u = o.up;
                o.right = r * c - u * sn;
                o.up = u * c + r * sn;
                // The inner shoulder ends before the centre of a tight bend.
                float room = MathF.Abs(o.curve) > 1e-4f ? 0.82f / MathF.Abs(o.curve) - o.half : 99f;
                if (o.curve > 0f) o.shoulderR = Math.Clamp(o.shoulderR, 0f, Math.Max(0f, room)); else o.shoulderL = Math.Clamp(o.shoulderL, 0f, Math.Max(0f, room));
            }
            t.finish = t.Length;
            foreach (var (index, add) in marks) add(t, distance(index));
            t.checkpoints.Sort();
            float low = float.MaxValue;
            foreach (var o in t.samples) low = Math.Min(low, o.pos.Y);
            t.killY = low - 25f;
            return t;
        }

        /// <summary>Two passes of a box blur over ±window metres.</summary>
        static void Smooth(Func<int, float> get, Action<int, float> set, int n, int window, bool closed)
        {
            var from = new float[n];
            for (int pass = 0; pass < 2; pass++)
            {
                for (int i = 0; i < n; i++) from[i] = get(i);
                for (int i = 0; i < n; i++)
                {
                    float sum = 0f;
                    for (int d = -window; d <= window; d++) { int j = i + d; sum += from[closed ? ((j % n) + n) % n : Math.Clamp(j, 0, n - 1)]; }
                    set(i, sum / (2 * window + 1));
                }
            }
        }
    }
}

using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// What stands on one straight of a kart circuit. It fills exactly the length and climb it is given, so any
    /// piece fits on any straight that is long enough.
    /// </summary>
    public readonly struct KartPiece
    {
        public readonly Part[] parts;
        /// <summary>Shortest straight, and the climbs (metres) this piece can deal with.</summary>
        public readonly float need, low, high;
        public readonly Action<TrackBuilder, float, float> lay;
        public KartPiece(float need, float low, float high, Action<TrackBuilder, float, float> lay, params Part[] parts)
        { this.need = need; this.low = low; this.high = high; this.lay = lay; this.parts = parts; }
    }

    /// <summary>The straights of GoldenSchmidts Kart Adventure, for hand-made and generated circuits alike.</summary>
    public static class KartPieces
    {
        public const float Half = 7f, Wide = 9.6f;
        public const byte Ground0 = 0, Deck = 3;

        // ---- small things on the road ------------------------------------------------------------

        static void Coins(TrackBuilder b, float offset, int count, float from, float to, float step = 3.2f)
        {
            for (int i = 0; i < count; i++) { float lat = from + (to - from) * i / Math.Max(1, count - 1); b.Mark(offset + i * step, (t, s) => t.coins.Add(new Coin { s = s, lat = lat })); }
        }
        static void Boxes(TrackBuilder b, float offset, params float[] lats) => b.Mark(offset, (t, s) => t.items.Add(new ItemRow { s = s, lats = lats }));
        static void Pad(TrackBuilder b, float offset, float lat, float half = 1.7f, float length = 6f) => b.Mark(offset, (t, s) => t.pads.Add(new Pad { s = s, lat = lat, half = half, length = length }));
        static void Luck(TrackBuilder b, float offset, float lat, int phase, float half = 1.9f) => b.Mark(offset, (t, s) => t.lucks.Add(new LuckField { s = s, length = 4.2f, lat = lat, half = half, phase = phase }));

        /// <summary>Plain road before and after a body of fixed length; the climb goes where nothing stands.</summary>
        static void Around(TrackBuilder b, float length, float climb, float body, float drop, float share, Action lay)
        {
            float rest = length - body, lead = rest * share, tail = rest - lead, rise = climb - drop;
            // A short lead stays level: the piece behind it wants a flat start.
            float up = lead > 30f ? rise * lead / rest : 0f;
            b.Straight(lead, up, 0f);
            lay();
            b.Straight(tail, rise - up, 0f);
        }

        // ---- the pieces --------------------------------------------------------------------------

        /// <summary>Start and finish straight: grid, gate, first boxes.</summary>
        public static KartPiece Start() => new(104f, -1f, 1f, (b, l, c) =>
        {
            b.Straight(l, c, 0f);
            b.Mark(-l + 52f, (t, s) => t.start = t.finish = s);
            Boxes(b, -l + 84f, -4.5f, -1.5f, 1.5f, 4.5f);
        });

        /// <summary>A short link between two bends.</summary>
        public static KartPiece Link() => new(2f, -9f, 9f, (b, l, c) => b.Straight(l, c, 0f));

        /// <summary>Nothing but a clear run: coins on one side, a turbo pad on the other.</summary>
        public static KartPiece Open(float side) => new(24f, -9f, 9f, (b, l, c) =>
        {
            b.Straight(l, c, 0f);
            Coins(b, -l * 0.5f - 8f, 5, -4f * side, -4f * side);
            if (l > 40f) Pad(b, -l * 0.4f, 3.6f * side);
        }, Part.TurboPad);

        /// <summary>A row of golden boxes and coins on the way out.</summary>
        public static KartPiece Gold(float side) => new(26f, -9f, 9f, (b, l, c) =>
        {
            b.Straight(l, c, 0f);
            Boxes(b, -l * 0.55f, -4.5f, -1.5f, 1.5f, 4.5f);
            if (l > 34f) Coins(b, -l * 0.55f + 8f, 4, 3.6f * side, 3.6f * side);
        });

        /// <summary>Boxes and a row of luck fields that change their faces against each other.</summary>
        public static KartPiece LuckRow(int phase) => new(46f, -5f, 5f, (b, l, c) =>
        {
            b.Straight(l, c, 0f);
            Luck(b, -l * 0.5f, -4.4f, phase); Luck(b, -l * 0.5f, 0f, phase + 1); Luck(b, -l * 0.5f, 4.4f, phase + 2);
        }, Part.LuckField);

        /// <summary>A kicker and a hole: a tap on „Drift“ in the air pays with a turbo.</summary>
        public static KartPiece Jump(float gap) => new(66f + gap, -6f, 2f, (b, l, c) =>
            Around(b, l, c, 37f + gap, 1.6f - 2.2f, 0.4f, () =>
            {
                // The verge ends here, so everybody meets the plate and comes fast enough.
                b.Shoulders(0f, 0f).Straight(24f); Pad(b, -13f, 0f, 6f, 8f);
                b.Bridge(true).Ramp(13f, 1.6f).Gap(gap, 2.2f, 0f).Bridge(false).Shoulders(3f, 3f);
                Coins(b, 14f, 4, 0f, 0f);
            }), Part.Jump, Part.TurboPad);

        /// <summary>Three drums side by side in front of a hole.</summary>
        public static KartPiece Drums(float gap) => new(56f + gap, -6f, 3f, (b, l, c) =>
            Around(b, l, c, 23f + gap, -0.5f, 0.4f, () =>
            {
                b.Shoulders(0f, 0f).Straight(20f).Bridge(true);
                b.Mark(1f, (t, s) => { foreach (float lat in new[] { -4.7f, 0f, 4.7f }) t.trampolines.Add(new Trampoline { s = s, lat = lat, half = 2.2f, power = 11.5f }); });
                b.Straight(3f, 0f, 0f).Gap(gap, 0.5f, 0f).Bridge(false).Shoulders(3f, 3f);
                Coins(b, 10f, 4, -3f, 3f);
            }), Part.Trampoline, Part.Jump);

        /// <summary>The barrel cannon shoots everybody over a long gap.</summary>
        public static KartPiece Cannon(float gap) => new(50f + gap, -16f, 16f, (b, l, c) =>
            Around(b, l, 0f, gap + 6f, 0f, 0.42f, () =>
            {
                b.Bridge(true).Straight(4f).Effect(Effect.Cannon).Straight(2f).Gap(gap, -c, 0f).Effect(Effect.Cannon, false).Bridge(false);
                Boxes(b, 22f, -4f, 0f, 4f);
            }), Part.Cannon);

        /// <summary>Off the ramp and under the parasol: steer from coin to coin in the air.</summary>
        public static KartPiece Glider(float gap) => new(62f + gap, -14f, 4f, (b, l, c) =>
            Around(b, l, 0f, 14f + gap, 0f, 0.42f, () =>
            {
                b.Bridge(true).Ramp(14f, 1.8f).Effect(Effect.Glider).Gap(gap, 1.8f - c, 0f);
                b.Effect(Effect.Glider, false).Bridge(false);
                Coins(b, -gap * 0.78f, 5, -4.6f, -4.6f, 4f); Coins(b, -gap * 0.42f, 5, 4.6f, 4.6f, 4f);
            }), Part.Glider);

        /// <summary>Magnetic road through a loop. Contact charges both karts here.</summary>
        public static KartPiece Loop(float side) => new(102f, -4f, 4f, (b, l, c) =>
            Around(b, l, c, 72f, 0f, 0.3f, () =>
            {
                Pad(b, -12f, 0f, 2.6f, 8f);
                b.Bridge(true).Width(5.4f).Shoulders(0f, 0f).Effect(Effect.Magnet).Straight(24f).Loop(9.5f, side * 14.5f).Straight(12f).Shift(36f, -side * 14.5f).Effect(Effect.Magnet, false).Width(Half).Shoulders(3f, 3f).Bridge(false);
            }), Part.Magnet, Part.Loop, Part.TurboPad);

        /// <summary>Magnetic corkscrew: once around the axis.</summary>
        public static KartPiece Roll(float side) => new(92f, -4f, 7f, (b, l, c) =>
            Around(b, l, c, 76f, 0f, 0.4f, () =>
            {
                b.Bridge(true).Width(5.6f).Shoulders(0f, 0f).Effect(Effect.Magnet).Straight(8f).Roll(62f, side, 7.5f).Straight(6f).Effect(Effect.Magnet, false).Width(Half).Shoulders(3f, 3f).Bridge(false);
                Coins(b, -58f, 9, 0f, 0f, 5f);
            }), Part.Magnet, Part.Roll);

        /// <summary>An island in the middle: left the coins, right the narrow lane with the turbo.</summary>
        public static KartPiece Fork(float side) => new(84f, -4f, 4f, (b, l, c) =>
        {
            b.Straight(l * 0.14f, 0f, 0f).Width(Wide).Straight(l * 0.72f, c, 0f).Width(Half).Straight(l * 0.14f, 0f, 0f);
            float body = l * 0.6f, from = -l * 0.8f, lat = 1.2f * side;
            b.Mark(from, (t, s) => t.forks.Add(new GSG.Racing.Fork { s = s, length = body, lat = lat, half = 1.7f }));
            Coins(b, from + 14f, 6, -5.6f * side, -5.6f * side);
            Pad(b, from + 18f, 6.2f * side, 1.7f, 7f);
            if (body > 44f) Pad(b, from + 34f, 6.2f * side, 1.7f, 7f);
        }, Part.Fork, Part.TurboPad);

        /// <summary>Two belts that run with and against the race; the slow one carries the coins.</summary>
        public static KartPiece Belts(float side) => new(58f, -5f, 5f, (b, l, c) =>
        {
            b.Straight(l, c, 0f);
            float run = Math.Min(l * 0.62f, 46f), from = -l * 0.5f - run * 0.5f;
            b.Mark(from, (t, s) => { t.belts.Add(new Belt { s = s, length = run, lat = 3.5f * side, half = 3.1f, push = 8f }); t.belts.Add(new Belt { s = s, length = run, lat = -3.5f * side, half = 3.1f, push = -7f }); });
            Coins(b, from + 6f, (int)(run / 5f), -3.5f * side, -3.5f * side, 4f);
        }, Part.Belt);

        public static KartPiece Hammers(float side) => new(58f, -5f, 5f, (b, l, c) =>
        {
            b.Straight(l, c, 0f);
            b.Mark(-l * 0.62f, (t, s) => { t.hammers.Add(new Hammer { s = s, lat = -3.9f, half = 3.4f, period = 3.2f, phase = 0f }); t.hammers.Add(new Hammer { s = s, lat = 3.9f, half = 3.4f, period = 3.2f, phase = 0.5f }); });
            b.Mark(-l * 0.34f, (t, s) => t.hammers.Add(new Hammer { s = s, lat = 0f, half = 3.4f, period = 2.6f, phase = 0.25f }));
            Pad(b, -l * 0.34f - 3f, 5.2f * side, 1.5f);
        }, Part.Hammer, Part.TurboPad);

        /// <summary>Barrels cross the road on two lines, against each other.</summary>
        public static KartPiece Barrels(int lines) => new(34f + lines * 12f, -5f, 5f, (b, l, c) =>
        {
            b.Straight(l, c, 0f);
            for (int i = 0; i < lines; i++)
            {
                int k = i;
                b.Mark(-l * 0.5f + (i - (lines - 1) * 0.5f) * 13f, (t, s) => t.barrels.Add(new Barrel { s = s, from = -5.6f, to = 5.6f, radius = 1.15f, period = 3.6f + 0.5f * k, phase = 0.37f * k }));
            }
        }, Part.Barrels);
    }

    /// <summary>
    /// A closed circuit from its corners. Between two corners lies one <see cref="KartPiece"/>, the bends are cut
    /// so that the lap closes by itself: hand-made and generated tracks only choose corners and pieces.
    /// </summary>
    public sealed class KartRing
    {
        public struct Corner { public float x, z, y, radius; public Corner(float x, float z, float y, float radius = 28f) { this.x = x; this.z = z; this.y = y; this.radius = radius; } }

        public readonly List<Corner> corners = new();
        /// <summary>Piece on the way from corner i to corner i + 1.</summary>
        public readonly List<KartPiece> pieces = new();

        Vector2 P(int i) { var c = corners[((i % corners.Count) + corners.Count) % corners.Count]; return new Vector2(c.x, c.z); }
        static float Heading(Vector2 d) => MathF.Atan2(d.X, d.Y) * 180f / MathF.PI;

        /// <summary>Turn at corner i in degrees (right positive).</summary>
        public float Turn(int i)
        {
            float a = Heading(P(i + 1) - P(i)) - Heading(P(i) - P(i - 1));
            return a > 180f ? a - 360f : a < -180f ? a + 360f : a;
        }

        /// <summary>Straight road left between corner i and corner i + 1.</summary>
        public float Room(int i) => Vector2.Distance(P(i), P(i + 1)) - Tangent(i) - Tangent(i + 1);
        float Tangent(int i) { int k = i % corners.Count; float turn = Turn(k); return MathF.Abs(turn) < 0.05f ? 0f : TrackBuilder.Tangent(turn, corners[k].radius); }
        public float Climb(int i) => corners[(i + 1) % corners.Count].y - corners[i].y;
        public bool Fits(int i, in KartPiece piece) => Room(i) >= piece.need && Climb(i) >= piece.low && Climb(i) <= piece.high;

        /// <summary>Metres a whole race of each length should have.</summary>
        public static readonly float[] Metres = { 2150f, 3150f, 4700f };

        public RaceTrack Build(string name, out float error, RaceLength size = RaceLength.Medium)
        {
            int n = corners.Count;
            var dir = Vector2.Normalize(P(1) - P(0)); var at = P(0) + dir * Tangent(0);
            var b = new TrackBuilder(new Vector3(at.X, corners[0].y, at.Y), Heading(dir));
            for (int i = 0; i < n; i++)
            {
                b.Width(KartPieces.Half).Walls(true, true).Shoulders(3f, 3f).Zone(KartPieces.Ground0).Bridge(false);
                pieces[i].lay(b, Room(i), Climb(i));
                int next = (i + 1) % n; float turn = Turn(next);
                if (MathF.Abs(turn) >= 0.05f) b.Curve(turn, corners[next].radius);
                // Gates stand in the middle of three bends.
                if (i == n / 4 || i == n / 2 || i == n - 2) b.Checkpoint(-4f);
            }
            var t = b.Close(name, out error);
            // Where the road crosses another one it stands on pillars.
            for (int i = 0; i < t.Count; i++)
                for (int j = 0; j < t.Count && !t.samples[i].bridge; j += 3)
                {
                    float dx = t.samples[i].pos.X - t.samples[j].pos.X, dz = t.samples[i].pos.Z - t.samples[j].pos.Z;
                    if (t.samples[i].pos.Y - t.samples[j].pos.Y > 4f && dx * dx + dz * dz < 24f * 24f && MathF.Abs(t.Ahead(i * t.ds, j * t.ds)) > 40f) t.samples[i].bridge = true;
                }
            t.size = size; t.laps = Math.Clamp((int)MathF.Round(Metres[(int)size] / t.Length), 2, 4);
            // Coins never float over a hole, except where everybody flies past them.
            t.coins.RemoveAll(c => { var o = t.At(c.s); return o.ground == Ground.None && (o.effect & Effect.Glider) == 0; });
            return t;
        }
    }
}

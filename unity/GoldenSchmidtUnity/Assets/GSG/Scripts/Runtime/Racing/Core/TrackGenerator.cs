using System;
using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// Makes a track from a number. It lays the parts of the kit one after the other, takes back what does not
    /// fit, and then lets <see cref="TrackCheck"/> drive the result: only a track that has really been driven to
    /// the finish leaves this class. All numbers were driven beforehand (<see cref="TrackTable"/>), so the same
    /// number is the same track on every device, and at once. A device that arrives at another shape drives
    /// itself. Should every try fail, a hand-made track takes the place: there is always something to race on.
    /// </summary>
    public static class TrackGenerator
    {
        public const int Numbers = 10000, Tries = 60;
        /// <summary>First number of each length: 0–2999 kurz, 3000–6999 mittel, 7000–9999 lang.</summary>
        static readonly int[] From = { 0, 3000, 7000, Numbers };
        public static RaceLength SizeOf(int number) => number < From[1] ? RaceLength.Short : number < From[2] ? RaceLength.Medium : RaceLength.Long;
        /// <summary>Numbers of one length, the second one excluded; −1 = any length.</summary>
        public static (int from, int to) Range(int size) => size < 0 ? (0, Numbers) : (From[size], From[size + 1]);
        const uint TrickyGame = 0x51F15E5Du, KartGame = 0x2C1B3C6Du;

        public struct Result
        {
            public RaceTrack track;
            public int tries;
            /// <summary>Taken from the table: driven beforehand, not now.</summary>
            public bool known;
            public bool fallback;
            /// <summary>Why the thrown away tries failed, for the test.</summary>
            public List<string> rejected;
        }

        static RaceRandom Dice(int number, int attempt, uint game)
        {
            var r = new RaceRandom((uint)number * 2654435761u ^ ((uint)attempt + 1u) * 40503u * 65537u ^ game);
            for (int i = 0; i < 6; i++) r.Next();
            return r;
        }

        public static Result Tricky(int number) => Make(false, number);
        public static Result Kart(int number) => Make(true, number);

        static RaceTrack Plan(bool kart, int number, int attempt, out string wrong) =>
            kart ? KartPlan(Dice(number, attempt, KartGame), SizeOf(number), out wrong) : TrickyPlan(Dice(number, attempt, TrickyGame), SizeOf(number), out wrong);

        /// <param name="drive">Ignore the table and drive every try; <paramref name="more"/> asks for further proof (table tool).</param>
        public static Result Make(bool kart, int number, bool drive = false, Func<RaceTrack, string> more = null)
        {
            var result = new Result { rejected = new List<string>() }; string wrong;
            if (!drive && TrackTable.Find(kart, number, out int attempt, out char mark))
            {
                var t = Plan(kart, number, attempt, out wrong);
                if (wrong == null && Mark(t) == mark) { result.tries = attempt + 1; result.known = true; result.track = Sign(t, kart, number); return result; }
            }
            for (int i = 0; i < Tries; i++)
            {
                result.tries = i + 1;
                var t = Plan(kart, number, i, out wrong);
                wrong ??= kart ? TrackCheck.Kart(t) : TrackCheck.Tricky(t, out _);
                wrong ??= more?.Invoke(t);
                if (wrong == null) { result.track = Sign(t, kart, number); return result; }
                result.rejected.Add(wrong);
            }
            result.fallback = true;
            var made = kart ? RaceTracks.Kart : RaceTracks.Tricky;
            int spare = Array.IndexOf(kart ? RaceTracks.KartSizes : RaceTracks.TrickySizes, SizeOf(number));
            result.track = Sign(made[spare](), kart, number);
            return result;
        }

        /// <summary>Short check mark of a shape: another length or other parts mean another mark.</summary>
        public static char Mark(RaceTrack t)
        {
            int sum = (int)(t.Length / 10f) * 5 + t.theme * 3 + t.stretches.Count * 11 + t.pads.Count * 7;
            foreach (var x in t.stretches) sum += (int)x.part * 13;
            return TrackTable.Letters[sum % TrackTable.Letters.Length];
        }

        static readonly string[] First = { "Donner", "Funken", "Drachen", "Adler", "Hammer", "Blitz", "Wolfs", "Gold", "Glut", "Sturm", "Runen", "Raben", "Teufels", "Kristall", "Schatten", "Amboss" };
        static readonly string[] Second = { "schlucht", "grat", "sturz", "kehre", "pass", "klamm", "schleife", "steig", "jagd", "bogen", "wirbel", "rampe" };

        /// <summary>The name of a number is known before its track is built.</summary>
        public static string Name(bool kart, int number)
        {
            var r = Dice(number, 0, kart ? KartGame : TrickyGame);
            return First[r.Range(0, First.Length)] + Second[r.Range(0, Second.Length)];
        }

        static RaceTrack Sign(RaceTrack t, bool kart, int number) { t.id = "zufall-" + number; t.name = Name(kart, number); return t; }

        static void Shuffle<T>(List<T> list, RaceRandom r) { for (int i = list.Count - 1; i > 0; i--) { int j = r.Range(0, i + 1); (list[i], list[j]) = (list[j], list[i]); } }

        // ---- GoldenSchmidts Tricky Tracks: a chain from start to finish -----------------------------------------

        /// <summary>One try: null and a reason when the pieces found no room.</summary>
        static RaceTrack TrickyPlan(RaceRandom r, RaceLength size, out string wrong)
        {
            var b = new TrackBuilder(new Vector3(0f, 90f, 0f), 0f).Width(8f).Walls(true, true).Zone(RaceTracks.Plateau).Bridge(false)
                .Straight(16f).Start(-8f).Straight(64f, -3f, 0f);
            b.Boost(-42f, r.Value() < 0.4f);
            float Range(float x, float y) => r.Range(x, y);
            // Turns lean back towards the first direction, so the road wanders but does not bite its tail.
            float Side() => MathF.Abs(b.Yaw) > 1.7f ? -MathF.Sign(b.Yaw) : r.Value() < 0.5f - b.Yaw * 0.16f ? 1f : -1f;
            void Land() => b.Zone(RaceTracks.Canyon).Bridge(false);
            void Air() => b.Zone(RaceTracks.Scaffold).Bridge(true);
            bool Try(Action<float> lay)
            {
                var at = b.Save(); int from = b.Points; float side = Side();
                for (int k = 0; k < 6; k++)
                {
                    lay(k % 2 == 0 ? side : -side);
                    if (b.Free(from)) return true;
                    b.Back(at);
                }
                return false;
            }

            // The bends between the big parts.
            void Bend(float m)
            {
                Land();
                float kind = r.Value();
                if (kind < 0.34f) b.Curve(m * Range(38f, 86f), Range(62f, 104f), Range(-5f, 0f), 10f).Straight(Range(22f, 44f));
                else if (kind < 0.66f) b.Curve(m * Range(92f, 145f), Range(39f, 50f), Range(-2f, 0f), 9f).Straight(Range(28f, 46f));
                else if (kind < 0.8f) b.Width(9f).Curve(m * Range(158f, 176f), Range(34f, 39f), 0f, 8f).Width(8f).Straight(Range(30f, 44f));
                else b.Curve(m * Range(50f, 66f), Range(50f, 60f), Range(-2f, 0f), 8f).Straight(14f).Curve(-m * Range(60f, 84f), Range(45f, 54f), 0f, 9f).Straight(Range(26f, 40f));
                if (r.Value() < 0.45f) b.Boost(-18f);
            }

            // The big parts.
            void Jump(float m)
            {
                float gap = Range(42f, 56f), drop = Range(3f, 8f);
                b.Straight(68f).Boost(-50f, r.Value() < 0.35f); Air();
                b.Ramp(26f, Range(2f, 2.5f)).Gap(gap, drop, -0.17f).Width(9.5f).Straight(92f, -8.5f, 0f).Width(8f);
            }
            void Glide(float m)
            {
                b.Straight(92f).Boost(-68f, true, 0f, 3.5f, 12f); Air();
                b.Ramp(28f, 3f).Effect(Effect.SlowMotion).Gap(Range(58f, 68f), Range(8f, 10f), -0.18f).Effect(Effect.SlowMotion, false).Width(10f).Straight(112f, -9.5f, 0f).Width(8f);
            }
            void Loop(float m) { b.Straight(66f).Boost(-50f, true, 0f, 3.5f, 12f); Air(); b.Width(6.5f).Straight(14f).Loop(Range(14f, 17f), m * 20f).Straight(48f).Width(8f); }
            void Roll(float m) { b.Straight(66f).Boost(-50f, true, 0f, 3.5f, 12f); Air(); b.Width(6.5f).Roll(Range(104f, 126f), m, Range(7f, 8f)).Straight(38f).Width(8f); }
            void Over(float m)
            {
                b.Straight(62f).Boost(-46f); Air();
                b.Width(7f).Effect(Effect.Magnet).Straight(10f).Roll(Range(70f, 80f), 0.5f, 7f).Straight(Range(24f, 46f)).Curve(m * Range(20f, 40f), Range(120f, 150f)).Straight(Range(20f, 34f)).Roll(Range(70f, 80f), 0.5f, 7f).Straight(12f).Effect(Effect.Magnet, false).Width(8f).Straight(24f);
            }
            void Steep(float m) { b.Straight(52f).Boost(-38f); Air(); b.Curve(m * Range(120f, 168f), Range(56f, 66f), Range(-3f, 3f), Range(58f, 64f)).Straight(Range(40f, 56f)); }
            void Coast(float m)
            {
                Land();
                b.Straight(60f, -2f, -0.07f).Boost(-42f, true, 0f, 3.5f, 12f).Effect(Effect.EngineOff).Straight(34f, -3.2f, -0.11f);
                int bends = r.Range(2, 4);
                for (int i = 0; i < bends; i++, m = -m) { float a = Range(46f, 76f), radius = Range(80f, 100f); b.Curve(m * a, radius, -0.115f * TrackBuilder.CurveLength(a, radius), 10f, -0.11f); }
                b.Straight(44f, -4f, -0.05f).Effect(Effect.EngineOff, false).Straight(30f, -0.7f, 0f).Boost(-22f);
            }
            void Ice(float m)
            {
                Land(); b.Surface(Ground.Ice).Width(11f);
                if (r.Value() < 0.5f) b.Curve(m * Range(48f, 64f), Range(108f, 125f), -2f, 6f).Curve(-m * Range(52f, 70f), Range(100f, 118f), -2f, 6f).Straight(24f);
                else b.Curve(m * Range(80f, 105f), Range(68f, 80f), 0f, 15f).Straight(20f);
                b.Surface(Ground.Road).Width(8f).Straight(20f);
            }
            void Dirt(float m)
            {
                b.Zone(RaceTracks.Tunnel).Bridge(false).Surface(Ground.Dirt);
                b.Curve(m * Range(44f, 60f), Range(68f, 82f), -2f, 6f).Curve(-m * Range(58f, 74f), Range(58f, 68f), -2f, 6f);
                if (r.Value() < 0.5f) b.Curve(m * Range(38f, 56f), Range(66f, 80f), 0f, 5f);
                b.Straight(30f).Surface(Ground.Road); Land(); b.Straight(18f);
            }
            void Waves(float m) { Land(); b.Straight(22f).Waves(r.Range(3, 6), Range(1.2f, 1.6f), Range(26f, 29f)).Straight(26f); }
            void Cockpit(float m)
            {
                b.Straight(24f).Effect(Effect.Cockpit);
                float kind = r.Value();
                if (kind < 0.35f) Steep(m); else if (kind < 0.65f) Loop(m); else { Bend(m); Bend(-m); }
                b.Effect(Effect.Cockpit, false).Straight(16f);
            }

            var deck = new List<Action<float>> { Jump, Glide, Loop, Roll, Over, Steep, Coast, Ice, Dirt, Waves, Cockpit };
            Shuffle(deck, r);
            int parts = size == RaceLength.Short ? r.Range(2, 4) : size == RaceLength.Medium ? r.Range(4, 7) : r.Range(8, 11), least = size == RaceLength.Short ? 2 : size == RaceLength.Medium ? 4 : 7, laid = 0;
            // The first gate counts from here on; afterwards one gate per part.
            for (int i = 0; i < deck.Count && laid < parts; i++)
            {
                var before = b.Save();
                if (!Try(Bend)) { b.Back(before); continue; }
                b.Checkpoint(-3f);
                if (!Try(deck[i])) { b.Back(before); continue; }
                laid++;
                if (r.Value() < 0.3f) Try(Bend);
            }
            wrong = laid < least ? "zu wenig Platz für die Bauteile" : null;
            if (wrong != null) return null;
            bool end = Try(Bend); if (end) b.Checkpoint(-3f);
            bool leap = r.Value() < 0.6f;
            end = Try(_ =>
            {
                b.Straight(72f).Boost(-54f, r.Value() < 0.5f);
                if (leap) { Air(); b.Ramp(28f, Range(2.4f, 3f)).Gap(Range(50f, 66f), Range(6f, 9f), -0.18f); }
                b.Zone(RaceTracks.Arena).Bridge(false).Width(11f).Straight(118f, leap ? -9f : 0f, 0f).Finish(-10f).Straight(110f);
            });
            if (!end) { wrong = "kein Platz für das Ziel"; return null; }
            var t = b.Build("");
            t.theme = r.Range(0, 3); t.size = size;
            return t;
        }

        // ---- GoldenSchmidts Kart Adventure: a closed ring of corners --------------------------------------------

        static RaceTrack KartPlan(RaceRandom r, RaceLength length, out string wrong)
        {
            var ring = new KartRing(); var points = new List<Vector3>();
            bool eight = r.Value() < 0.45f;
            int n = eight ? r.Range(9, 12) : r.Range(7, 11);
            float turn = r.Range(0f, MathF.PI * 2f), size = eight ? r.Range(180f, 225f) : r.Range(175f, 220f), tall = r.Range(2f, 7f), swing = r.Range(0f, 6.28f), mirror = r.Value() < 0.5f ? -1f : 1f;
            if (length == RaceLength.Short) { size *= 0.8f; n = Math.Max(7, n - 2); } else if (length == RaceLength.Long) { size *= 1.14f; n = Math.Min(12, n + 1); }
            for (int i = 0; i < n; i++)
            {
                float a = (i + r.Range(-0.24f, 0.24f)) / n * MathF.PI * 2f; Vector3 p;
                if (eight)
                {
                    // Two eyes; one arm crosses high above the other.
                    a += MathF.PI / n;
                    p = new Vector3(MathF.Sin(a) * size, 8f * MathF.Cos(a) + r.Range(-1.5f, 1.5f), MathF.Sin(2f * a) * size * r.Range(0.62f, 0.8f));
                }
                else
                {
                    float far = size * r.Range(0.56f, 1.06f);
                    p = new Vector3(MathF.Sin(a) * far * 1.12f, tall * MathF.Sin(a + swing) + r.Range(-1.5f, 1.5f), MathF.Cos(a) * far * 0.9f);
                }
                points.Add(new Vector3((p.X * MathF.Cos(turn) - p.Z * MathF.Sin(turn)) * mirror, p.Y + 14f, p.X * MathF.Sin(turn) + p.Z * MathF.Cos(turn)));
            }
            // The longest side carries the start.
            int first = 0; float longest = 0f;
            for (int i = 0; i < n; i++) { float d = Vector3.Distance(points[i], points[(i + 1) % n]); if (d > longest) { longest = d; first = i; } }
            for (int i = 0; i < n; i++) { var p = points[(first + i) % n]; ring.corners.Add(new KartRing.Corner(p.X, p.Z, p.Y)); }
            var c1 = ring.corners[1]; c1.y = ring.corners[0].y; ring.corners[1] = c1;
            // Every bend as wide as its sides allow.
            for (int i = 0; i < n; i++)
            {
                float bend = MathF.Abs(ring.Turn(i));
                if (bend > 142f) { wrong = "Ecke zu spitz"; return null; }
                var c = ring.corners[i]; var q = new Vector2(c.x, c.z); var last = ring.corners[(i + n - 1) % n]; var next = ring.corners[(i + 1) % n];
                float room = Math.Min(Vector2.Distance(q, new Vector2(last.x, last.z)), Vector2.Distance(q, new Vector2(next.x, next.z))) * 0.42f;
                float radius = bend < 1f ? 40f : room / Math.Max(0.05f, TrackBuilder.Tangent(Math.Max(bend, 1f), 1f));
                c.radius = Math.Clamp(radius, 0f, bend > 100f ? r.Range(26f, 32f) : r.Range(30f, 42f)); ring.corners[i] = c;
                if (c.radius < 21f) { wrong = "Ecke zu eng"; return null; }
            }
            float S() => r.Value() < 0.5f ? -1f : 1f;
            var none = KartPieces.Link();
            for (int i = 0; i < n; i++) { if (ring.Room(i) < 3f) { wrong = "Ecken zu dicht"; return null; } ring.pieces.Add(none); }
            ring.pieces[0] = KartPieces.Start();
            if (!ring.Fits(0, ring.pieces[0])) { wrong = "keine Startgerade"; return null; }

            var deck = new List<KartPiece>
            {
                KartPieces.Cannon(r.Range(48f, 80f)), KartPieces.Glider(r.Range(60f, 90f)), KartPieces.Loop(S()), KartPieces.Roll(S()), KartPieces.Fork(S()), KartPieces.Belts(S()),
                KartPieces.Hammers(S()), KartPieces.Barrels(r.Range(1, 3)), KartPieces.LuckRow(r.Range(0, 4)), KartPieces.Drums(r.Range(10f, 13f)), KartPieces.Jump(r.Range(11f, 14f))
            };
            Shuffle(deck, r);
            // The long sides choose first; one of the shorter ones keeps the second row of golden boxes.
            var order = new List<int>(); for (int i = 1; i < n; i++) order.Add(i);
            order.Sort((x, y) => ring.Room(y).CompareTo(ring.Room(x)));
            int gold = -1; for (int k = order.Count - 1; k >= 0 && gold < 0; k--) if (order[k] >= n / 3 && order[k] <= n - 2 && ring.Fits(order[k], KartPieces.Gold(1f))) gold = order[k];
            if (gold < 0) { wrong = "kein Platz für Goldwürfel"; return null; }
            ring.pieces[gold] = KartPieces.Gold(S());
            int laid = 0;
            foreach (int i in order)
            {
                if (i == gold) continue;
                // Among the first cards that fit the one that needs most room: cannon and loop find their long side.
                int card = -1;
                for (int k = 0, seen = 0; k < deck.Count && seen < 4; k++)
                {
                    if (!ring.Fits(i, deck[k])) continue;
                    seen++;
                    if (card < 0 || deck[k].need > deck[card].need) card = k;
                }
                if (card >= 0) { ring.pieces[i] = deck[card]; deck.RemoveAt(card); laid++; }
                else if (ring.Fits(i, KartPieces.Open(1f))) ring.pieces[i] = KartPieces.Open(S());
            }
            if (laid < (length == RaceLength.Short ? 3 : 4)) { wrong = "zu wenig Platz für die Bauteile"; return null; }
            var t = ring.Build("", out float error, length);
            t.theme = r.Range(0, 3);
            wrong = error > 1.5f ? $"Ring schließt nicht ({error:0.0} m)" : t.Length < 750f || t.Length > 2200f ? $"Länge {t.Length:0} m" : null;
            return t;
        }
    }
}

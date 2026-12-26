using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// The hand-made tracks. The generator picks the same pieces and has to pass the same checks
    /// (<see cref="TrackCheck"/>): nothing crosses, the test driver and all bots reach the finish.
    /// </summary>
    public static class RaceTracks
    {
        /// <summary>Scenery tags of the canyon run.</summary>
        public const byte Plateau = 0, Canyon = 1, Scaffold = 2, Tunnel = 3, Mine = 4, Arena = 5;
        /// <summary>Scenery tags of the island circuit.</summary>
        public const byte Village = 0, Meadow = 1, Forge = 2, Viaduct = 3, Beach = 4, Grove = 5;

        /// <summary>The worlds a track can stand in.</summary>
        public const int CanyonWorld = 0, NeonWorld = 1, FrostWorld = 2, IslandWorld = 0, SkyWorld = 1, MineWorld = 2;

        public static readonly System.Func<RaceTrack>[] Tricky = { GoldenCanyon, NeonNight, FrostRidge, TitanRun };
        public static readonly System.Func<RaceTrack>[] Kart = { ForgeIsland, SkyYard, GoldMine };
        public static readonly string[] TrickyNames = { "Goldene Schlucht", "Neonnacht", "Frostgrat", "Titanenlauf" };
        public static readonly string[] KartNames = { "Goldschmiede-Eiland", "Himmelswerft", "Goldgräberstollen" };
        /// <summary>Length of each track in the order above; known without building it.</summary>
        public static readonly RaceLength[] TrickySizes = { RaceLength.Medium, RaceLength.Short, RaceLength.Medium, RaceLength.Long }, KartSizes = { RaceLength.Short, RaceLength.Medium, RaceLength.Long };

        static RaceTrack In(this RaceTrack t, string id, int theme, RaceLength size = RaceLength.Medium, int laps = 0) { t.id = id; t.theme = theme; t.size = size; if (laps > 0) t.laps = laps; return t; }

        /// <summary>GoldenSchmidts Tricky Tracks: from the plateau down into the canyon, through a loop and a mine to the arena.</summary>
        public static RaceTrack GoldenCanyon() => new TrackBuilder(new Vector3(0f, 74f, 0f), 0f)
            .Width(8f).Walls(true, true).Zone(Plateau).Bridge(false)
            .Straight(16f).Start(-8f)
            .Straight(62f, -4f, -0.12f).Boost(-16f)
            .Zone(Canyon).Bridge(false).Curve(65f, 110f, -10f, 14f, -0.05f)
            .Straight(60f, -3f, 0f)
            // First drift: a wide left that tightens the grip.
            .Curve(-105f, 42f, 0f, 9f).Checkpoint(6f)
            .Straight(64f, -1.5f, 0f).Boost(-44f)
            // Jump over the side arm of the canyon.
            .Zone(Scaffold).Bridge(true).Ramp(26f, 2.1f).Gap(46f, 2.5f, -0.14f)
            .Width(9f).Straight(84f, -6f, 0f)
            .Width(8f).Zone(Canyon).Bridge(false).Curve(58f, 52f, 0f, 8f).Straight(16f).Curve(-76f, 44f, 0f, 9f)
            .Straight(76f, 0f, 0f).Boost(-56f, true, 0f, 3.5f, 12f)
            .Zone(Scaffold).Bridge(true).Width(6.5f).Loop(16f, 18f).Checkpoint(4f)
            .Straight(52f).Width(8f)
            // Steep wall.
            .Curve(-150f, 58f, -4f, 62f).Straight(64f, -8f, -0.1f).Boost(-34f)
            .Zone(Canyon).Bridge(false).Straight(52f, -3f, 0f)
            // Hairpin: the drift of the track.
            .Width(9f).Curve(176f, 32f, 0f, 8f).Checkpoint(8f)
            // Two crests that lift the wheels.
            .Width(8f).Straight(30f, 1.6f, 0.15f).Straight(12f, 0f, -0.13f).Straight(26f, 0f, 0.15f).Straight(12f, 0f, -0.14f).Straight(44f, -1f, 0f)
            .Mark(0f, (t, s) => t.stretches.Add(new Stretch { part = Part.Waves, s = s - 124f, length = 80f }))
            // The mine: dirt under the wheels, neon rings overhead.
            .Zone(Tunnel).Bridge(false).Surface(Ground.Dirt).Curve(-52f, 74f, -3f, 5f).Curve(70f, 58f, -2f, 6f).Curve(-40f, 70f, 0f, 5f).Straight(36f)
            .Surface(Ground.Road).Zone(Mine).Bridge(false).Curve(-84f, 52f, 0f, 9f)
            .Straight(76f, -1f, 0f).Boost(-60f, true, 0f, 3.5f, 12f)
            // The big jump into the arena.
            .Zone(Scaffold).Bridge(true).Ramp(30f, 3f).Gap(72f, 8f, -0.2f)
            .Zone(Arena).Bridge(false).Width(11f).Straight(120f, -10f, 0f).Finish(-10f)
            .Straight(110f)
            .Build("Goldene Schlucht").In("goldene-schlucht", CanyonWorld);

        /// <summary>
        /// GoldenSchmidts Tricky Tracks: a roller coaster in the night sky. Two rolls, a stretch upside down on the magnetic road,
        /// a steep wall from the cockpit and the big jump in slow motion.
        /// </summary>
        public static RaceTrack NeonNight() => new TrackBuilder(new Vector3(0f, 46f, 0f), 0f)
            .Width(7.5f).Walls(true, true).Zone(Plateau).Bridge(true)
            .Straight(16f).Start(-8f)
            .Straight(76f).Boost(-60f, true, 0f, 3.5f, 12f)
            // Corkscrew right after the start.
            .Zone(Scaffold).Width(6.5f).Roll(118f, 1f, 7.5f).Straight(34f).Width(8f)
            .Curve(-98f, 46f, 2f, 9f).Checkpoint(6f)
            // On the ceiling: half a roll up, a sweep upside down, half a roll back.
            .Straight(70f).Boost(-52f)
            .Width(7f).Effect(Effect.Magnet).Straight(10f).Roll(74f, 0.5f, 7f).Straight(46f).Curve(34f, 130f).Straight(30f).Roll(74f, 0.5f, 7f).Straight(12f).Effect(Effect.Magnet, false)
            .Width(8f).Straight(24f).Curve(112f, 40f, 0f, 9f).Checkpoint(6f)
            // From the cockpit through steep wall and loop.
            .Straight(26f).Effect(Effect.Cockpit).Straight(56f).Boost(-40f, true, 0f, 3.5f, 12f)
            .Curve(-160f, 62f, 3f, 64f).Straight(52f).Boost(-40f)
            .Width(6.5f).Loop(15f, -18f).Straight(40f).Width(8f).Effect(Effect.Cockpit, false)
            .Curve(-74f, 58f, 0f, 9f).Checkpoint(4f)
            // The jump over the city in slow motion.
            .Straight(90f).Boost(-66f, true, 0f, 3.5f, 12f)
            .Ramp(28f, 3f).Effect(Effect.SlowMotion).Gap(64f, 9f, -0.18f).Effect(Effect.SlowMotion, false)
            .Zone(Arena).Width(10.5f).Straight(118f, -9f, 0f).Finish(-10f)
            .Straight(110f)
            .Build("Neonnacht").In("neonnacht", NeonWorld, RaceLength.Short);

        /// <summary>
        /// GoldenSchmidts Tricky Tracks: down from the frozen summit. Ice, a long ride without the engine and the crests at the
        /// foot of the mountain: who keeps the speed wins.
        /// </summary>
        public static RaceTrack FrostRidge() => new TrackBuilder(new Vector3(0f, 128f, 0f), 0f)
            .Width(8f).Walls(true, true).Zone(Plateau).Bridge(false)
            .Straight(16f).Start(-8f)
            .Straight(60f, -4f, -0.1f).Boost(-16f)
            .Zone(Canyon).Curve(-78f, 92f, -9f, 12f, -0.04f).Straight(36f, -1.5f, 0f)
            // The frozen lake: hardly any grip, but room to slide.
            .Surface(Ground.Ice).Width(11f).Curve(58f, 118f, -2f, 5f).Curve(-66f, 108f, -2f, 5f).Straight(26f).Surface(Ground.Road).Width(8f).Checkpoint(6f)
            .Straight(62f, -1.5f, 0f).Boost(-46f)
            .Zone(Scaffold).Bridge(true).Ramp(26f, 2.2f).Gap(52f, 7f, -0.18f).Width(9f).Straight(92f, -9f, 0f)
            .Width(8.5f).Zone(Canyon).Bridge(false).Curve(166f, 36f, 0f, 8f).Checkpoint(8f)
            // Engine off: 300 metres along the ridge, always downhill.
            .Straight(64f, -2f, -0.07f).Boost(-46f, true, 0f, 3.5f, 12f)
            .Effect(Effect.EngineOff).Straight(40f, -4f, -0.11f).Curve(-62f, 96f, -11f, 10f, -0.11f).Curve(78f, 84f, -12f, 10f, -0.11f).Curve(-52f, 78f, -8f, 9f, -0.1f).Straight(46f, -4f, -0.05f).Effect(Effect.EngineOff, false)
            .Straight(30f, -0.7f, 0f).Boost(-24f).Checkpoint(-4f)
            .Straight(20f).Waves(4, 1.5f, 27f).Straight(24f)
            // Frozen bend with a bank, then the last jump into the valley.
            .Surface(Ground.Ice).Width(10f).Curve(96f, 66f, 0f, 15f).Surface(Ground.Road).Width(8f).Checkpoint(5f)
            .Straight(70f).Boost(-54f)
            .Zone(Scaffold).Bridge(true).Ramp(26f, 2.4f).Gap(50f, 7f, -0.18f)
            .Zone(Arena).Bridge(false).Width(11f).Straight(112f, -8f, 0f).Finish(-10f)
            .Straight(110f)
            .Build("Frostgrat").In("frostgrat", FrostWorld);

        /// <summary>
        /// GoldenSchmidts Tricky Tracks: the long one. Two loops, a ride along the ceiling, the old mine, a stretch without the
        /// engine and three jumps: whoever keeps the nerve for a whole minute is a titan.
        /// </summary>
        public static RaceTrack TitanRun() => new TrackBuilder(new Vector3(0f, 150f, 0f), 0f)
            .Width(8f).Walls(true, true).Zone(Plateau).Bridge(false)
            .Straight(16f).Start(-8f)
            .Straight(70f, -4f, -0.08f).Boost(-30f)
            .Zone(Canyon).Curve(62f, 88f, -5f, 12f, -0.04f).Straight(70f, -2f, 0f).Boost(-50f, true, 0f, 3.5f, 12f)
            // First loop, then a hairpin.
            .Zone(Scaffold).Bridge(true).Width(6.5f).Loop(16f, -19f).Straight(50f).Width(8f)
            .Zone(Canyon).Bridge(false).Width(9f).Curve(-172f, 35f, 0f, 8f).Checkpoint(8f).Width(8f)
            .Straight(68f).Boost(-50f)
            .Zone(Scaffold).Bridge(true).Ramp(26f, 2.2f).Gap(50f, 6f, -0.17f).Width(9f).Straight(90f, -8f, 0f).Width(8f)
            .Zone(Canyon).Bridge(false).Curve(118f, 46f, 0f, 9f).Checkpoint(6f)
            // Without the engine down to the old mine.
            .Straight(62f, -2f, -0.07f).Boost(-44f, true, 0f, 3.5f, 12f)
            .Effect(Effect.EngineOff).Straight(38f, -3.8f, -0.11f).Curve(-66f, 92f, -12f, 10f, -0.11f).Curve(58f, 86f, -10f, 10f, -0.11f).Straight(44f, -4f, -0.05f).Effect(Effect.EngineOff, false)
            .Straight(30f, -0.7f, 0f).Boost(-22f).Checkpoint(-4f)
            .Zone(Tunnel).Surface(Ground.Dirt).Curve(-54f, 74f, -2f, 6f).Curve(66f, 62f, -2f, 6f).Curve(-44f, 70f, 0f, 5f).Straight(32f).Surface(Ground.Road)
            .Zone(Canyon).Straight(20f).Curve(-128f, 42f, 0f, 9f).Checkpoint(6f)
            // Along the ceiling.
            .Straight(64f).Boost(-48f)
            .Zone(Scaffold).Bridge(true).Width(7f).Effect(Effect.Magnet).Straight(10f).Roll(76f, 0.5f, 7f).Straight(34f).Curve(-30f, 135f).Straight(26f).Roll(76f, 0.5f, 7f).Straight(12f).Effect(Effect.Magnet, false)
            .Width(8f).Straight(24f).Zone(Canyon).Bridge(false).Curve(-84f, 52f, 0f, 9f).Straight(30f).Checkpoint(-3f)
            .Straight(20f).Waves(4, 1.5f, 27f).Straight(26f)
            // Steep wall and the second loop in one go.
            .Straight(52f).Boost(-38f).Zone(Scaffold).Bridge(true).Curve(142f, 60f, 0f, 62f).Straight(66f).Boost(-50f, true, 0f, 3.5f, 12f)
            .Width(6.5f).Loop(15f, 18f).Straight(48f).Width(8f)
            .Zone(Canyon).Bridge(false).Curve(-96f, 50f, 0f, 9f).Checkpoint(5f)
            .Straight(76f).Boost(-60f, true, 0f, 3.5f, 12f)
            .Zone(Scaffold).Bridge(true).Ramp(30f, 3f).Gap(68f, 9f, -0.19f)
            .Zone(Arena).Bridge(false).Width(11f).Straight(120f, -10f, 0f).Finish(-10f)
            .Straight(110f)
            .Build("Titanenlauf").In("titanenlauf", CanyonWorld, RaceLength.Long);

        static RaceTrack Ring(string name, string id, int theme, RaceLength size, int laps, KartRing.Corner[] corners, params KartPiece[] pieces)
        {
            var ring = new KartRing();
            ring.corners.AddRange(corners); ring.pieces.AddRange(pieces);
            string tight = "";
            for (int i = 0; i < pieces.Length; i++) if (!ring.Fits(i, pieces[i])) tight += $" Stück {i} braucht {pieces[i].need:0} m ({pieces[i].low:0} … {pieces[i].high:0} m hoch), Platz ist {ring.Room(i):0} m bei {ring.Climb(i):0} m Höhe.";
            if (tight != "") throw new System.InvalidOperationException(name + ":" + tight);
            return ring.Build(name, out _).In(id, theme, size, laps);
        }

        /// <summary>GoldenSchmidts Kart Adventure: the airship yard above the clouds. Almost everything here flies.</summary>
        public static RaceTrack SkyYard() => Ring("Himmelswerft", "himmelswerft", SkyWorld, RaceLength.Medium, 2, new KartRing.Corner[]
        {
            new(0f, -104f, 20f, 34f), new(0f, 88f, 20f, 34f), new(-82f, 158f, 22f, 31f), new(-22f, 296f, 28f, 30f), new(176f, 258f, 40f, 34f),
            new(196f, 58f, 40f, 33f), new(92f, 22f, 39f, 25f), new(140f, -124f, 38f, 27f), new(-124f, -70f, 24f, 34f), new(-134f, -196f, 21f, 32f), new(-36f, -206f, 20f, 32f)
        },
            KartPieces.Start(), KartPieces.LuckRow(0), KartPieces.Roll(1f), KartPieces.Cannon(68f), KartPieces.Loop(-1f), KartPieces.Gold(-1f), KartPieces.Drums(12f), KartPieces.Glider(86f), KartPieces.Gold(1f), KartPieces.Open(-1f), KartPieces.Link());

        /// <summary>GoldenSchmidts Kart Adventure: the gold diggers' pit. Belts, barrels and hammers never stop working.</summary>
        public static RaceTrack GoldMine() => Ring("Goldgräberstollen", "goldgraeberstollen", MineWorld, RaceLength.Long, 3, new KartRing.Corner[]
        {
            new(0f, -100f, 17f, 34f), new(0f, 92f, 17f, 34f), new(74f, 166f, 14f, 32f), new(206f, 128f, 10f, 33f), new(202f, -20f, 6f, 32f), new(92f, -52f, 4f, 26f),
            new(-128f, -30f, 4f, 36f), new(-168f, 92f, 8f, 29f), new(-98f, 168f, 12f, 27f), new(-64f, 40f, 15f, 32f), new(-64f, -182f, 17f, 27f)
        },
            KartPieces.Start(), KartPieces.Open(1f), KartPieces.Belts(1f), KartPieces.Hammers(-1f), KartPieces.LuckRow(1), KartPieces.Fork(1f), KartPieces.Barrels(2), KartPieces.Link(), KartPieces.Gold(1f), KartPieces.Jump(13f), KartPieces.Link());

        /// <summary>GoldenSchmidts Kart Adventure: a figure of eight over the forge island.</summary>
        public static RaceTrack ForgeIsland()
        {
            static TrackBuilder.Node N(float x, float y, float z, byte zone, float half = 7f, float left = 3.5f, float right = 3.5f) =>
                new() { x = x, y = y, z = z, half = half, shoulderL = left, shoulderR = right, zone = zone, ground = Ground.Road };
            var nodes = new List<TrackBuilder.Node>
            {
                N(0, 1, -66, Village, 7.5f, 2.5f, 2.5f),
                N(0, 1, 0, Village, 8f, 2.5f, 2.5f),
                N(0, 1, 62, Village, 7.5f, 3f, 3f),
                N(30, 2, 114, Meadow, 7f, 4f, 7f),
                N(86, 5, 118, Meadow, 7f, 4f, 7f),
                N(118, 8, 76, Forge, 7.5f, 1.5f, 1.5f),
                N(102, 10, 24, Forge, 7.5f, 1.5f, 1.5f),
                N(56, 11, -4, Viaduct, 7f, 0f, 0f),
                N(0, 11, -20, Viaduct, 7f, 0f, 0f),
                N(-52, 9, -14, Viaduct, 7.5f, 0f, 0f),
                N(-98, 5, 12, Meadow, 7.5f, 5f, 5f),
                N(-122, 2, 62, Beach, 7.5f, 7f, 3f),
                N(-96, 1, 112, Beach, 7f, 7f, 4f),
                N(-52, 1, 118, Beach, 7f, 5f, 4f),
                N(-28, 1, 80, Grove, 6.5f, 3f, 4f),
                N(-38, 1, 28, Grove, 6.5f, 4f, 4f),
                N(-46, 1, -44, Grove, 7f, 3f, 3f),
                N(-46, 1, -96, Village, 7f, 5f, 3f),
                N(-39, 1, -114, Village, 7f, 5f, 3f),
                N(-23, 1, -122, Village, 7f, 5f, 3f),
                N(-7, 1, -114, Village, 7f, 5f, 3f),
                N(0, 1, -96, Village, 7.5f, 3f, 2.5f),
            };
            void Change(int i, System.Func<TrackBuilder.Node, TrackBuilder.Node> f) => nodes[i] = f(nodes[i]);
            foreach (int i in new[] { 7, 8, 9 }) Change(i, q => { q.bridge = true; return q; });
            Change(7, q => { q.openR = true; return q; });
            Change(9, q => { q.gap = 15f; q.ramp = 1.6f; return q; });
            var (t, at) = TrackBuilder.Circuit("Goldschmiede-Eiland", nodes);
            t.start = t.finish = at[1];
            foreach (int i in new[] { 5, 10, 16 }) t.checkpoints.Add(at[i]);
            t.checkpoints.Sort();

            void Boxes(float s, params float[] lats) => t.items.Add(new ItemRow { s = t.Wrap(s), lats = lats });
            Boxes(at[2] + 24f, -4.5f, -1.5f, 1.5f, 4.5f);
            Boxes(at[7] + 14f, -4f, 0f, 4f);
            Boxes(at[11] + 20f, -4.5f, -1.5f, 1.5f, 4.5f);
            Boxes(at[16] + 6f, -4f, -1.3f, 1.3f, 4f);

            void Pad(float s, float lat, float half = 1.7f, float length = 6f) => t.pads.Add(new Pad { s = t.Wrap(s), lat = lat, half = half, length = length });
            Pad(at[4] + 30f, 3.5f);
            Pad(at[9] - 24f, 0f, 2.4f, 8f);
            Pad(at[13] - 6f, -4f);
            Pad(at[17] - 26f, 3.5f);

            void Coins(float s, int count, float from, float to)
            {
                for (int i = 0; i < count; i++) t.coins.Add(new Coin { s = t.Wrap(s + i * 3.2f), lat = from + (to - from) * i / System.Math.Max(1, count - 1) });
            }
            Coins(at[1] + 34f, 4, 3f, 3f);
            Coins(at[3] + 14f, 6, 5f, 9f);
            Coins(at[8] + 6f, 5, -3f, 2f);
            Coins(at[10] + 12f, 5, -4f, -4f);
            Coins(at[12] + 6f, 6, -6f, -9f);
            Coins(at[15] + 12f, 6, 4f, -4f);
            Coins(at[18] + 4f, 4, 4f, 4f);

            t.hammers.Add(new Hammer { s = at[5] + 26f, lat = -3.9f, half = 3.4f, period = 3.2f, phase = 0f });
            t.hammers.Add(new Hammer { s = at[5] + 26f, lat = 3.9f, half = 3.4f, period = 3.2f, phase = 0.5f });
            t.hammers.Add(new Hammer { s = at[6] + 6f, lat = 0f, half = 3.4f, period = 2.6f, phase = 0.25f });
            return t.In("goldschmiede-eiland", IslandWorld, RaceLength.Short, 2);
        }
    }
}

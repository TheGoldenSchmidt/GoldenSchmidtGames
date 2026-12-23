using System.Collections.Generic;
using System.Numerics;

namespace GSG.Racing
{
    /// <summary>
    /// The hand-made tracks. Later a generator picks the same pieces and has to pass the same checks
    /// (<c>scripts/unity-race-sim-test</c>): nothing crosses, the test driver and all bots reach the finish.
    /// </summary>
    public static class RaceTracks
    {
        /// <summary>Scenery tags of the canyon run.</summary>
        public const byte Plateau = 0, Canyon = 1, Scaffold = 2, Tunnel = 3, Mine = 4, Arena = 5;
        /// <summary>Scenery tags of the island circuit.</summary>
        public const byte Village = 0, Meadow = 1, Forge = 2, Viaduct = 3, Beach = 4, Grove = 5;

        /// <summary>Tricky Tracks: from the plateau down into the canyon, through a loop and a mine to the arena.</summary>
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
            // The mine: dirt under the wheels, neon rings overhead.
            .Zone(Tunnel).Bridge(false).Surface(Ground.Dirt).Curve(-52f, 74f, -3f, 5f).Curve(70f, 58f, -2f, 6f).Curve(-40f, 70f, 0f, 5f).Straight(36f)
            .Surface(Ground.Road).Zone(Mine).Bridge(false).Curve(-84f, 52f, 0f, 9f)
            .Straight(76f, -1f, 0f).Boost(-60f, true, 0f, 3.5f, 12f)
            // The big jump into the arena.
            .Zone(Scaffold).Bridge(true).Ramp(30f, 3f).Gap(72f, 8f, -0.2f)
            .Zone(Arena).Bridge(false).Width(11f).Straight(120f, -10f, 0f).Finish(-10f)
            .Straight(110f)
            .Build("Goldene Schlucht");

        /// <summary>Kart Adventure: a figure of eight over the forge island.</summary>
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
            return t;
        }
    }
}

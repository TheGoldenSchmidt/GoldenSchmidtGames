using UnityEngine;

namespace GSG.Racing
{
    public partial class TrickyGame
    {
        // ---- Neonnacht: a roller coaster above the lights of a city ------------------------------

        void Neon(MeshBag bag, MeshBag lamps)
        {
            RaceTheme.Neon.Apply();
            var site = new RaceSite(track); float street = site.low - 72f;
            TrackMesh.Build(track, new TrackLook
            {
                road = Palette.NeonRoad, roadAlt = Palette.NeonRoadAlt, line = Palette.Tile, curbA = Palette.Door, curbB = Palette.Rune,
                dirt = Palette.NeonTower, dirtAlt = Palette.NeonTowerTop, shoulder = Palette.NeonTower, shoulderAlt = Palette.NeonTower, ice = Palette.Ice, iceAlt = Palette.IceAlt,
                wall = Palette.Wall, wallAlt = Palette.NeonTower, rail = Palette.Hold, side = Palette.NeonTower, arrow = Palette.Accent, wallHeight = 1.15f
            }, world, (x, z) => street);
            Edge(Palette.Rune, Palette.Door);
            Tunnel(bag, Palette.NeonTower, Palette.NeonTowerTop, Palette.NeonTower, Palette.Rune);
            City(bag, site, street);
            for (int i = 0; i < 5; i++)
            {
                var o = track.samples[(int)(track.Count * (i + 0.5f) / 5f)]; float side = i % 2 == 0 ? 1f : -1f;
                RaceProps.Airship(bag, o.pos.U() + new Vector3(o.right.X, 0f, o.right.Z) * (side * (62f + i * 8f)) + Vector3.up * (26f + i % 3 * 10f), i * 73f, 2.1f, Palette.NeonTowerTop, Palette.Wall);
            }
        }

        /// <summary>A line of light on both barriers: the road draws itself into the night.</summary>
        void Edge(Color left, Color right)
        {
            foreach (float side in new[] { -1f, 1f })
            {
                var bag = new MeshBag(140f);
                for (int i = 0; i + 3 < track.Count; i += 3)
                {
                    ref readonly var a = ref track.samples[i]; ref readonly var b = ref track.samples[i + 3];
                    if (a.ground == Ground.None || b.ground == Ground.None || !(side < 0f ? a.wallL && b.wallL : a.wallR && b.wallR)) continue;
                    Vector3 P(in TrackSample o, float h, float w) => o.pos.U() + o.right.U() * (side * (o.half + (side < 0f ? o.shoulderL : o.shoulderR) + w)) + o.up.U() * h;
                    bag.Quad(P(a, 1.17f, 0.06f), P(a, 1.17f, 0.4f), P(b, 1.17f, 0.4f), P(b, 1.17f, 0.06f), a.up.U(), Color.white);
                    bag.Quad(P(a, 0.62f, 0.5f), P(a, 0.82f, 0.5f), P(b, 0.82f, 0.5f), P(b, 0.62f, 0.5f), a.right.U() * side, Color.white);
                }
                var c = side < 0f ? left : right;
                bag.Build(world, "Lichtkante", Light(c, 1.5f), false);
            }
        }

        void City(MeshBag bag, RaceSite site, float street)
        {
            var random = new System.Random(17); float R(float a, float b) => a + (float)random.NextDouble() * (b - a);
            var windows = new[] { new MeshBag(160f), new MeshBag(160f), new MeshBag(160f) };
            // The streets far below: a grid of light in the haze.
            var ground = new MeshBag(); var grid = new MeshBag(); float reach = site.reach + 420f; var c = site.centre;
            ground.Quad(new Vector3(c.x - reach, street, c.z - reach), new Vector3(c.x + reach, street, c.z - reach), new Vector3(c.x + reach, street, c.z + reach), new Vector3(c.x - reach, street, c.z + reach), Vector3.up, Palette.NeonTower);
            for (float d = -reach; d <= reach; d += 46f)
            {
                grid.Quad(new Vector3(c.x + d - 1.1f, street + 0.4f, c.z - reach), new Vector3(c.x + d + 1.1f, street + 0.4f, c.z - reach), new Vector3(c.x + d + 1.1f, street + 0.4f, c.z + reach), new Vector3(c.x + d - 1.1f, street + 0.4f, c.z + reach), Vector3.up, Color.white);
                grid.Quad(new Vector3(c.x - reach, street + 0.4f, c.z + d - 1.1f), new Vector3(c.x - reach, street + 0.4f, c.z + d + 1.1f), new Vector3(c.x + reach, street + 0.4f, c.z + d + 1.1f), new Vector3(c.x + reach, street + 0.4f, c.z + d - 1.1f), Vector3.up, Color.white);
            }
            ground.Build(world, "Stadtboden", null, false); grid.Build(world, "Straßenlicht", Light(Palette.Hold, 1.1f), false);
            for (int i = 0; i < 150; i++)
            {
                if (!site.Spot(random, 16f, i < 80 ? 70f : 190f, out var at, out _)) continue;
                float w = R(9f, 17f), d = R(9f, 17f);
                if (site.Away(at) < 7f + w * 0.75f) continue;
                float top = at.y + (i % 4 == 0 ? R(8f, 46f) : R(-34f, 4f)), h = top - street; var mid = new Vector3(at.x, street + h / 2f, at.z); float yaw = random.Next(4) * 15f;
                var q = Quaternion.Euler(0f, yaw, 0f); bag.Place(mid, q); var glow = windows[i % 3]; glow.Place(mid, q);
                bag.Box(Vector3.zero, new Vector3(w, h, d), Palette.NeonTower, null, Palette.NeonTowerTop); bag.Box(new Vector3(0f, h / 2f + 1.4f, 0f), new Vector3(w * 0.6f, 2.8f, d * 0.6f), Palette.NeonTowerTop);
                if (i % 5 == 0) { bag.Box(new Vector3(0f, h / 2f + 8f, 0f), new Vector3(0.5f, 12f, 0.5f), Palette.NeonTowerTop); glow.Box(new Vector3(0f, h / 2f + 14f, 0f), Vector3.one * 1.1f, Color.white); }
                // Rows of windows on the upper floors, one glowing edge from top to bottom.
                int rows = Mathf.Min(7, (int)(h / 7f));
                for (int k = 0; k < rows; k++)
                    foreach (float s in new[] { -1f, 1f })
                    {
                        float y = h / 2f - 4f - k * 6.4f, share = R(0.35f, 0.8f), off = R(-0.1f, 0.1f);
                        glow.Quad(new Vector3((off - share / 2f) * w, y, s * (d / 2f + 0.06f)), new Vector3((off + share / 2f) * w, y, s * (d / 2f + 0.06f)), new Vector3((off + share / 2f) * w, y + 1.5f, s * (d / 2f + 0.06f)), new Vector3((off - share / 2f) * w, y + 1.5f, s * (d / 2f + 0.06f)), Vector3.forward * s, Color.white);
                        glow.Quad(new Vector3(s * (w / 2f + 0.06f), y, (off - share / 2f) * d), new Vector3(s * (w / 2f + 0.06f), y, (off + share / 2f) * d), new Vector3(s * (w / 2f + 0.06f), y + 1.5f, (off + share / 2f) * d), new Vector3(s * (w / 2f + 0.06f), y + 1.5f, (off - share / 2f) * d), Vector3.right * s, Color.white);
                    }
                if (i % 3 == 0) glow.Box(new Vector3(w / 2f, h / 2f - 16f, d / 2f), new Vector3(0.5f, 30f, 0.5f), Color.white);
                bag.Home(); glow.Home();
            }
            var tones = new[] { Palette.LavaGlow, Palette.NeonBlue, Palette.Door };
            for (int i = 0; i < 3; i++) windows[i].Build(world, "Fenster", Light(tones[i], 1.25f), false);
        }

        // ---- Frostgrat: down from the summit -----------------------------------------------------

        static float Peaks(float road, float away, float x, float z)
        {
            float low = road - 0.8f - Mathf.Min(away, 10f) * 0.06f, open = Noise(x, z, 110f, 3f), rough = Noise(x, z, 24f, 8f);
            float t = Mathf.Clamp01((away - 9f - 14f * rough) / 62f), high = Mathf.Lerp(-34f, 58f, Mathf.InverseLerp(0.3f, 0.7f, open));
            return low + high * Mathf.SmoothStep(0f, 1f, t) + (rough - 0.5f) * Mathf.Min(9f, away * 0.16f);
        }

        static Color Snow(Vector3 p, Vector3 n, float away)
        {
            float grain = Noise(p.x, p.z, 15f, 6f);
            if (n.y > 0.74f) return Color.Lerp(Palette.FrostSnow, Palette.FrostShade, Mathf.Round(grain * 3f) / 3f * 0.55f);
            return n.y > 0.6f ? Palette.FrostShade : grain > 0.5f ? Palette.FrostRock : Palette.FrostRockDeep;
        }

        void Frost(MeshBag bag, MeshBag lamps)
        {
            RaceTheme.Frost.Apply();
            land = new RaceLand(track, 9f, 130f, 26f, Peaks);
            land.Build(world, "Gelände", Snow);
            TrackMesh.Build(track, new TrackLook
            {
                road = Palette.Hex("#5b6799"), roadAlt = Palette.Hex("#6370a3"), line = Palette.Paper, curbA = Palette.Pusher, curbB = Palette.Paper,
                dirt = Palette.FrostShade, dirtAlt = Color.Lerp(Palette.FrostShade, Palette.FrostRock, 0.25f), shoulder = Palette.FrostSnow, shoulderAlt = Palette.FrostShade, ice = Palette.Ice, iceAlt = Palette.IceAlt,
                wall = Palette.Pusher, wallAlt = Palette.Paper, rail = Palette.Gold, side = Palette.FrostRockDeep, arrow = Palette.Accent, wallHeight = 1.15f
            }, world, land.Height);
            River(new Color(0.75f, 1.7f, 2.2f), new Color(0.08f, 0.3f, 0.62f));
            Tunnel(bag, Palette.FrostRockDeep, Palette.FrostShade, Palette.FrostSnow, Palette.Ice);
            var random = new System.Random(29);
            for (int i = 0; i < 170; i++) if (land.Spot(random, 5.8f, 48f, out var at)) RaceProps.Pine(bag, at, 1.1f + (float)random.NextDouble() * 1.5f, i, Palette.FrostPine, Palette.FrostSnow);
            for (int i = 0; i < 70; i++) if (land.Spot(random, 7f, 60f, out var at)) { float s = 1.5f + (float)random.NextDouble() * 4.5f; bag.Rock(at + Vector3.up * s * 0.15f, new Vector3(s, s * 0.9f, s), Palette.FrostRock, Palette.FrostSnow, i); }
            for (int i = 0; i < 44; i++) if (land.Spot(random, 8f, 30f, out var at)) RaceProps.Crystal(bag, at, 1f + (float)random.NextDouble() * 2f, i, Palette.Ice, Palette.NeonBlue, Palette.FrostSnow);
            // Horns of rock and ice against the sky.
            for (int i = 0; i < 22; i++)
            {
                if (!land.Spot(random, 40f, 125f, out var at)) continue;
                float h = 26f + (float)random.NextDouble() * 44f, w = 12f + (float)random.NextDouble() * 14f; var foot = at - Vector3.up * 8f;
                bag.Prism(foot, w, w * 0.36f, h * 0.66f, 6, i % 2 == 0 ? Palette.FrostRock : Palette.FrostRockDeep, null, null, i * 0.3f); bag.Prism(foot + Vector3.up * (h * 0.64f), w * 0.4f, 0f, h * 0.42f, 6, Palette.FrostSnow, null, null, i * 0.3f);
            }
            for (int i = 14; i < track.Count; i += 34)
            {
                var o = track.samples[i];
                if (o.bridge || o.ground == Ground.None || o.up.Y < 0.97f || o.zone == RaceTracks.Tunnel) continue;
                float side = i / 34 % 2 == 0 ? 1f : -1f;
                // Snow poles show the way in the white.
                bag.Place(o.pos.U() + o.right.U() * (side * (o.half + 1.6f)), Quaternion.LookRotation(o.fwd.U()));
                for (int k = 0; k < 5; k++) bag.Box(new Vector3(0f, k * 0.8f - 0.1f, 0f), new Vector3(0.2f, 0.8f, 0.2f), k % 2 == 0 ? Palette.Pusher : Palette.Paper);
                bag.Home();
                if (i / 34 % 3 == 0) RaceProps.Lamp(bag, lamps, o.pos.U() + o.right.U() * (-side * (o.half + 1.5f)) - Vector3.up * 0.4f, Quaternion.LookRotation(o.right.U() * side).eulerAngles.y);
            }
            for (int i = 0; i < 7; i++)
            {
                var o = track.samples[(int)(track.Count * (i + 0.6f) / 7.5f)]; float side = i % 2 == 0 ? 1f : -1f;
                RaceProps.Balloon(bag, o.pos.U() + new Vector3(o.right.X, 0f, o.right.Z) * (side * (58f + i * 9f)) + Vector3.up * (34f + i % 3 * 12f), 1.8f, Palette.Players[i % 6], Palette.Paper);
            }
            Fx.Looping("Schneefall", Camera.main.transform, new Vector3(34f, 18f, 34f), Palette.WithAlpha(Palette.Paper, 0.85f), 46f, 2.6f, 2.2f, 0.13f, false, new Vector3(0.3f, -1f, 0f)).transform.localPosition = new Vector3(0f, 4f, 16f);
        }
    }
}

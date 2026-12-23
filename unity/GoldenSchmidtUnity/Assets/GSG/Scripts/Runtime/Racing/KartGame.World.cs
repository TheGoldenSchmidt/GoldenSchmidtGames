using UnityEngine;

namespace GSG.Racing
{
    public partial class KartGame
    {
        Transform world;
        RaceLand land;
        Material padGlow, forgeGlow;
        /// <summary>Beside the forge on the island; on random tracks it moves out of the way.</summary>
        Vector2 Volcano = new(172f, 52f);
        bool Home => track.id == "goldschmiede-eiland";
        const float Sea = -1.4f;

        void BuildWorld()
        {
            world = new GameObject("Welt").transform;
            var bag = new MeshBag(90f); var lamps = new MeshBag();
            if (track.theme == RaceTracks.SkyWorld) Skies(bag, lamps); else if (track.theme == RaceTracks.MineWorld) Mine(bag, lamps); else Isle(bag, lamps);
            TrackParts.Build(track, world);
            StartLine(bag, lamps);
            bag.Build(world, "Kulisse");
            forgeGlow = new Material(Kit.Toon(Palette.LavaGlow, 0f, 0f, Palette.LavaGlow * 1.5f)) { name = "Glut" };
            lamps.Build(world, "Glut", forgeGlow, false);
        }

        /// <summary>The forge island: village, forge under the volcano, viaduct, beach and palm grove.</summary>
        void Isle(MeshBag bag, MeshBag lamps)
        {
            if (!Home) { var site = new RaceSite(track); Volcano = new Vector2(site.centre.x + site.reach + 78f, site.centre.z + 20f); }
            land = new RaceLand(track, 6f, 78f, Home ? 0f : 10f, Shape);
            land.Build(world, "Gelände", Paint);
            TrackMesh.Build(track, new TrackLook
            {
                road = Palette.KartRoad, roadAlt = Palette.KartRoadAlt, line = Palette.Paper, curbA = Palette.Player(0), curbB = Palette.Paper,
                dirt = Palette.IslePlank, dirtAlt = Palette.IslePlankDeep, shoulder = Palette.IsleGrass, shoulderAlt = Color.Lerp(Palette.IsleGrass, Palette.IsleGrassDeep, 0.35f),
                wall = Palette.Paper, wallAlt = Palette.Player(0), rail = Palette.Gold, side = Palette.IsleCliffDeep, arrow = Palette.Accent, wallHeight = 0.8f
            }, world, land.Height);
            var sea = new Material(Resources.Load<Material>("GSG/Materials/Lava")) { name = "Meer" };
            sea.SetColor("_HotColor", new Color(0.32f, 0.78f, 1f)); sea.SetColor("_CrustColor", Palette.IsleSea.linear); sea.SetFloat("_Scale", 9f); sea.SetVector("_Flow", new Vector4(0.1f, 0.06f, 0f, 0f)); sea.SetFloat("_Contrast", 3.2f);
            var water = new MeshBag(); water.Quad(new Vector3(-700f, Sea, -700f), new Vector3(700f, Sea, -700f), new Vector3(700f, Sea, 700f), new Vector3(-700f, Sea, 700f), Vector3.up, Color.white);
            water.Build(world, "Meer", sea, false);

            Village(bag, lamps); Forge(bag, lamps); Greenery(bag);
            Fx.Looping("Funkenflug", world, new Vector3(26f, 1f, 26f), Palette.LavaGlow, 22f, 5f, 5f, 0.5f, true, new Vector3(0.2f, 1f, 0f)).transform.position = new Vector3(Volcano.x, 40f, Volcano.y);
        }

        static float Noise(float x, float z, float size, float seed) => Mathf.PerlinNoise(x / size + 100f + seed, z / size + 100f + seed * 3f);

        float Shape(float road, float away, float x, float z)
        {
            float bump = Noise(x, z, 17f, 2f), h = road - 0.6f + (bump - 0.4f) * Mathf.Min(2.4f, away * 0.16f);
            h = Mathf.Lerp(h, -5.5f, Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(15f, 34f, away + bump * 6f)));
            float d = Vector2.Distance(new Vector2(x, z), Volcano) * (0.92f + 0.16f * Noise(x, z, 12f, 7f));
            float cone = d < 9f ? 33f : 46f * Mathf.Pow(Mathf.Clamp01(1f - (d - 9f) / 44f), 1.35f) - 5.5f;
            return Mathf.Max(h, cone);
        }

        Color Paint(Vector3 p, Vector3 n, float away)
        {
            float grain = Noise(p.x, p.z, 9f, 4f);
            if (Vector2.Distance(new Vector2(p.x, p.z), Volcano) < 50f && p.y > 1.5f) return p.y > 31f ? Palette.Hot : Color.Lerp(Palette.IsleCliffDeep, Palette.KombatPlum, 0.35f + 0.4f * Mathf.Round(grain * 3f) / 3f);
            if (p.y < 0.35f) return Color.Lerp(Palette.IsleSand, Palette.CanyonSand, grain * 0.5f);
            if (n.y < 0.72f) return Mathf.FloorToInt(p.y / 1.4f) % 2 == 0 ? Palette.IsleCliff : Palette.IsleCliffDeep;
            return Color.Lerp(Palette.IsleGrass, Palette.IsleGrassDeep, Mathf.Round(grain * 3f) / 3f * 0.8f);
        }

        void StartLine(MeshBag bag, MeshBag lamps)
        {
            RaceProps.Gate(bag, lamps, track, track.start + 1.2f, Palette.Player(0), Palette.Accent, 7f);
            RaceProps.Checker(bag, track, track.start, 2.4f);
            for (int i = 0; i < 6; i++)
            {
                // Grid boxes for the start.
                float s = track.start - 5.6f - i * 4.2f, lat = i % 2 == 0 ? -2.6f : 2.6f; var up = track.At(s).up.U();
                bag.Quad(track.On(s, lat - 1.1f, 0.03f), track.On(s, lat + 1.1f, 0.03f), track.On(s + 0.25f, lat + 1.1f, 0.03f), track.On(s + 0.25f, lat - 1.1f, 0.03f), up, Palette.Accent);
            }
            foreach (float side in new[] { -1f, 1f })
                for (int k = 0; k < 2; k++)
                {
                    float s = track.start - 12f + k * 26f; var o = track.At(s); var look = Quaternion.LookRotation(-o.right.U() * side);
                    var at = o.pos.U() + o.right.U() * (side * (o.half + 6.2f)) - Vector3.up * 0.6f;
                    if (RaceProps.Free(track, s, at, 21f)) RaceProps.Stand(bag, at, look, 20, 4, k * 2 + (side > 0f ? 11 : 10));
                }
            for (int i = 0; i < 26; i++)
            {
                float s = i * track.Length / 26f; var o = track.At(s);
                if (track.samples[track.Index(s)].bridge || o.ground == Ground.None || Mathf.Abs(track.Ahead(track.start, s)) < 40f) continue;
                float side = i % 2 == 0 ? 1f : -1f;
                RaceProps.Flag(bag, o.pos.U() + o.right.U() * (side * (o.half + (side > 0f ? o.shoulderR : o.shoulderL) + 1.2f)) - Vector3.up * 0.4f, Quaternion.LookRotation(o.fwd.U()).eulerAngles.y + 90f, Palette.Players[i % 6]);
            }
        }

        static void House(MeshBag bag, MeshBag lamps, Vector3 at, float yaw, float size, Color roof, int seed)
        {
            bag.Place(at - Vector3.up * 0.8f, yaw, size); lamps.Place(at - Vector3.up * 0.8f, yaw, size);
            float w = 4f + seed % 3 * 0.8f, h = 3.4f + seed % 2;
            bag.Box(new Vector3(0f, h / 2f, 0f), new Vector3(w, h, 4f), Palette.Stone); bag.Box(new Vector3(0f, 0.5f, 0f), new Vector3(w + 0.3f, 1f, 4.3f), Palette.Stone2);
            foreach (float x in new[] { -w / 2f, 0f, w / 2f }) bag.Box(new Vector3(x, h / 2f, 0f), new Vector3(0.22f, h, 4.12f), Palette.IslePlankDeep);
            bag.Box(new Vector3(0f, h, 0f), new Vector3(w + 0.2f, 0.25f, 4.2f), Palette.IslePlankDeep);
            // Gable roof.
            Vector3 a = new Vector3(-w / 2f - 0.5f, h, -2.6f), b = new Vector3(-w / 2f - 0.5f, h, 2.6f), c = new Vector3(-w / 2f - 0.5f, h + 2.6f, 0f), r = Vector3.right * (w + 1f);
            bag.Quad(a, a + r, c + r, c, new Vector3(0f, 1f, -1f), roof); bag.Quad(b, b + r, c + r, c, new Vector3(0f, 1f, 1f), Color.Lerp(roof, Palette.Ink, 0.15f)); bag.Tri(a, b, c, Vector3.left, Palette.Stone); bag.Tri(a + r, b + r, c + r, Vector3.right, Palette.Stone);
            bag.Box(new Vector3(w * 0.25f, h + 2.2f, 0.6f), new Vector3(0.7f, 2f, 0.7f), Palette.Stone2);
            foreach (float z in new[] { -2.02f, 2.02f }) foreach (float x in new[] { -w * 0.25f, w * 0.25f }) lamps.Box(new Vector3(x, h * 0.62f, z), new Vector3(0.7f, 0.9f, 0.06f), Color.white);
            bag.Box(new Vector3(0f, 1.1f, 2.05f), new Vector3(1f, 2.1f, 0.1f), Palette.IslePlank);
            bag.Home(); lamps.Home();
        }

        void Village(MeshBag bag, MeshBag lamps)
        {
            var random = new System.Random(5); var roofs = new[] { Palette.Player(0), Palette.Player(1), Palette.Player(4), Palette.Player(3) };
            int built = 0;
            for (int i = 0; i < 90 && built < 17; i++)
            {
                if (!land.Spot(random, 11f, 19f, out var at) || at.y < 0f || (Home && (at.z > 62f || at.x > 60f))) continue;
                float near = 99f; int best = 0;
                for (int j = 0; j < track.Count; j += 4) { float d = (track.samples[j].pos.U() - at).sqrMagnitude; if (j == 0 || d < near) { near = d; best = j; } }
                if (track.samples[best].bridge) continue;
                House(bag, lamps, at, Quaternion.LookRotation(Vector3.ProjectOnPlane(track.samples[best].pos.U() - at, Vector3.up)).eulerAngles.y, 0.85f + (float)random.NextDouble() * 0.4f, roofs[built % 4], built);
                built++;
            }
        }

        void Forge(MeshBag bag, MeshBag lamps)
        {
            // Big goldsmith's hall with chimneys and an anvil on the roof, beside the hammer stretch.
            if (Home) Hall(bag, lamps);
            // Lava runs down the volcano.
            for (int k = 0; k < 3; k++)
            {
                float a = 150f + k * 70f; Vector3 last = Vector3.zero;
                for (int i = 0; i < 12; i++)
                {
                    float r = 6f + i * 3f, w = (a + Mathf.Sin(i * 0.9f + k) * 9f) * Mathf.Deg2Rad; float x = Volcano.x + Mathf.Cos(w) * r, z = Volcano.y + Mathf.Sin(w) * r;
                    var p = new Vector3(x, Mathf.Max(land.Height(x, z), Sea) + 0.5f, z); var side = new Vector3(-Mathf.Sin(w), 0f, Mathf.Cos(w)) * (1.5f + 0.1f * i);
                    if (i > 0) lamps.Quad(last - side, last + side, p + side, p - side, Vector3.up + new Vector3(Mathf.Cos(w), 0f, Mathf.Sin(w)), Color.white);
                    last = p;
                }
            }
            for (int i = 0; i < track.Count; i += 18)
            {
                var q = track.samples[i];
                if (Home ? q.zone != RaceTracks.Forge && q.zone != RaceTracks.Viaduct : q.bridge || q.ground == Ground.None || q.up.Y < 0.97f || i / 18 % 3 != 0) continue;
                float side = i / 18 % 2 == 0 ? 1f : -1f;
                RaceProps.Lamp(bag, lamps, q.pos.U() + q.right.U() * (side * (q.half + Mathf.Max(q.shoulderL, q.shoulderR) + 0.2f)), Quaternion.LookRotation(-q.right.U() * side).eulerAngles.y, 4.4f);
            }
        }

        void Hall(MeshBag bag, MeshBag lamps)
        {
            var o = track.At(track.hammers[0].s + 8f); var at = o.pos.U() - o.right.U() * (o.half + 13f); at.y = o.pos.Y - 1f;
            float yaw = Quaternion.LookRotation(Vector3.ProjectOnPlane(o.right.U(), Vector3.up)).eulerAngles.y;
            bag.Place(at, yaw); lamps.Place(at, yaw);
            bag.Box(new Vector3(0f, 0f, 0f), new Vector3(22f, 14f, 12f), Palette.Stone2, null, Palette.Stone); bag.Box(new Vector3(0f, 7.3f, 0f), new Vector3(23f, 0.8f, 13f), Palette.Gold);
            foreach (float x in new[] { -8f, 8f }) { bag.Prism(new Vector3(x, 7f, -2f), 1.7f, 1.2f, 9f, 8, Palette.TankBrick, Palette.Ink); bag.Prism(new Vector3(x, 15.4f, -2f), 1.5f, 1.6f, 0.9f, 8, Palette.Gold, Palette.Ink); lamps.Prism(new Vector3(x, 16f, -2f), 1f, 0.8f, 0.4f, 8, Color.white); }
            bag.Box(new Vector3(0f, 8.6f, 1f), new Vector3(4f, 1.6f, 3f), Palette.Ink); bag.Box(new Vector3(0f, 10.1f, 1f), new Vector3(2.4f, 1.6f, 2f), Palette.Gold); bag.Box(new Vector3(0f, 11.5f, 1f), new Vector3(6f, 1.4f, 2.8f), Palette.Gold); bag.Prism(new Vector3(3f, 11.6f, 1f), 0.8f, 0f, 2.6f, 8, Palette.GoldDeep, null, Quaternion.Euler(0f, 0f, -90f));
            for (int i = -2; i <= 2; i++) { lamps.Box(new Vector3(i * 4.1f, 3.4f, 6.05f), new Vector3(2f, 3.4f, 0.1f), Color.white); bag.Arc(new Vector3(i * 4.1f, 5.1f, 6.05f), Quaternion.identity, 1.2f, 0.25f, 0f, 180f, 6, Palette.Gold); }
            bag.Home(); lamps.Home();
        }

        void Greenery(MeshBag bag)
        {
            var random = new System.Random(21);
            for (int i = 0; i < 120; i++) if (land.Spot(random, 4.6f, 28f, out var at) && at.y is > -0.6f and < 9f && (at - new Vector3(Volcano.x, at.y, Volcano.y)).magnitude > 50f) RaceProps.Palm(bag, at, 0.9f + (float)random.NextDouble() * 0.7f, i);
            for (int i = 0; i < 60; i++) if (land.Spot(random, 2f, 30f, out var at) && at.y > -2.5f) { float s = 0.8f + (float)random.NextDouble() * 2.2f; bag.Rock(at, new Vector3(s, s * 0.8f, s), Palette.IsleCliffDeep, Palette.IsleCliff, i); }
            for (int i = 0; i < 22; i++) if (land.Spot(random, 2f, 20f, out var at) && at.y > -0.4f) RaceProps.Crystal(bag, at, 0.6f + (float)random.NextDouble() * 0.7f, i);
            for (int i = 0; i < 80; i++)
            {
                if (!land.Spot(random, 1.5f, 16f, out var at) || at.y < 0.3f) continue;
                bag.Prism(at + Vector3.up * 0.5f, 0.9f, 0.25f, 1f, 6, Palette.IsleGrassDeep, Palette.IsleGrass); bag.Prism(at - Vector3.up * 0.2f, 0.7f, 0.9f, 0.8f, 6, Palette.IslePalm);
            }
            for (int i = 0; i < 7; i++) { float a = i * 0.9f + 0.4f; RaceProps.Balloon(bag, new Vector3(Mathf.Cos(a) * (120f + i * 14f), 38f + i % 3 * 13f, Mathf.Sin(a) * (130f + i * 10f)), 1.5f, Palette.Players[i % 6], i % 2 == 0 ? Palette.Paper : Palette.Accent); }
            // Sailing boats off the beach.
            for (int i = 0; i < 6; i++)
            {
                bag.Place(new Vector3(-185f - i % 2 * 22f, Sea + 0.1f, -40f + i * 38f), i * 70f, 1.5f);
                bag.Loft(new[] { new[] { new Vector3(0f, 0.2f, 3f), new Vector3(0.05f, 0.9f, 3f), new Vector3(-0.05f, 0.9f, 3f) }, new[] { new Vector3(0f, -0.3f, 0.6f), new Vector3(1f, 0.8f, 0.6f), new Vector3(-1f, 0.8f, 0.6f) }, new[] { new Vector3(0f, -0.2f, -2f), new Vector3(0.8f, 0.8f, -2f), new Vector3(-0.8f, 0.8f, -2f) } }, new[] { Palette.IslePlank, Palette.IslePlankDeep, Palette.IslePlank });
                bag.Box(new Vector3(0f, 2.8f, 0.2f), new Vector3(0.12f, 5f, 0.12f), Palette.IslePlankDeep);
                foreach (var side in new[] { Vector3.right, Vector3.left }) bag.Tri(new Vector3(0f, 5.2f, 0.1f), new Vector3(0f, 1.2f, 0.1f), new Vector3(0f, 1.2f, -2.2f), side, i % 2 == 0 ? Palette.Paper : Palette.Player(i));
                bag.Home();
            }
        }

        void PulseWorld(float t)
        {
            float p = Fx.Reduced ? 0.7f : 0.5f + 0.5f * Mathf.Sin(t * 6f);
            if (padGlow) padGlow.SetColor("_EmissionColor", Palette.Rune * (0.5f + 1.1f * p));
            if (forgeGlow) forgeGlow.SetColor("_EmissionColor", Palette.LavaGlow * (1.1f + 0.5f * p));
        }
    }
}

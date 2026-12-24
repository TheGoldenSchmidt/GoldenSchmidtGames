using UnityEngine;

namespace GSG.Racing
{
    public partial class KartGame
    {
        // ---- Himmelswerft: airship yard above the clouds -----------------------------------------

        void Skies(MeshBag bag, MeshBag lamps)
        {
            RaceTheme.Sky.Apply();
            var site = new RaceSite(track); float clouds = site.low - 30f; var random = new System.Random(31); float R(float a, float b) => a + (float)random.NextDouble() * (b - a);
            TrackMesh.Build(track, new TrackLook
            {
                road = Palette.Hex("#6f86c9"), roadAlt = Palette.Hex("#7a91d3"), line = Palette.Paper, curbA = Palette.Player(1), curbB = Palette.Paper,
                dirt = Palette.IslePlank, dirtAlt = Palette.IslePlankDeep, shoulder = Palette.IslePlank, shoulderAlt = Palette.CanyonSand,
                wall = Palette.Paper, wallAlt = Palette.Player(1), rail = Palette.Gold, side = Palette.IslePlankDeep, arrow = Palette.Accent, wallHeight = 0.8f
            }, world, (x, z) => 1e6f);
            var floor = new MeshBag(); float reach = site.reach + 520f; var c = site.centre;
            floor.Quad(new Vector3(c.x - reach, clouds - 5f, c.z - reach), new Vector3(c.x + reach, clouds - 5f, c.z - reach), new Vector3(c.x + reach, clouds - 5f, c.z + reach), new Vector3(c.x - reach, clouds - 5f, c.z + reach), Vector3.up, Palette.CloudShade);
            floor.Build(world, "Wolkenmeer", null, false);
            for (int i = 0; i < 150; i++) { float a = R(0f, 6.28f), d = Mathf.Sqrt(R(0f, 1f)) * (site.reach + 190f); RaceProps.Cloud(bag, new Vector3(c.x + Mathf.Cos(a) * d, clouds + R(-4f, 3f), c.z + Mathf.Sin(a) * d), R(16f, 38f), i); }
            for (int i = 0; i < 16; i++) if (site.Spot(random, 26f, 90f, out var at, out _)) RaceProps.Cloud(bag, at + Vector3.up * R(-8f, 26f), R(7f, 14f), 400 + i);
            // Floating islands beside the road: rock below, meadow, palms and houses on top.
            var roofs = new[] { Palette.Player(0), Palette.Player(1), Palette.Player(4), Palette.Player(3) }; int built = 0;
            for (int i = 0; i < 90 && built < 30; i++)
            {
                float w = R(7f, 13f);
                if (!site.Spot(random, w * 0.62f + 2f, 52f, out var at, out int near)) continue;
                at.y += R(-7f, -1.2f); float deep = w * R(0.7f, 1.1f); built++;
                bag.Prism(at - Vector3.up * 1.2f, w * 0.62f, w * 0.58f, 1.2f, 9, Palette.IsleGrassDeep, Palette.IsleGrass);
                bag.Prism(at - Vector3.up * (1.2f + deep * 0.45f), w * 0.4f, w * 0.6f, deep * 0.45f, 9, Palette.IsleCliff); bag.Prism(at - Vector3.up * (1.2f + deep), 0.1f, w * 0.4f, deep * 0.55f, 9, Palette.IsleCliffDeep);
                if (built % 3 == 0) House(bag, lamps, at + Vector3.up * 0.8f, Quaternion.LookRotation(Vector3.ProjectOnPlane(track.samples[near].pos.U() - at, Vector3.up)).eulerAngles.y, 0.85f, roofs[built / 3 % 4], built);
                else { RaceProps.Palm(bag, at, R(0.9f, 1.4f), i); RaceProps.Crystal(bag, at + new Vector3(w * 0.3f, 0f, w * 0.2f), R(0.5f, 0.9f), i); }
            }
            for (int i = 0; i < 8; i++)
            {
                var o = track.samples[(int)(track.Count * (i + 0.4f) / 8f)]; float side = i % 2 == 0 ? 1f : -1f;
                RaceProps.Airship(bag, o.pos.U() + new Vector3(o.right.X, 0f, o.right.Z) * (side * (40f + i % 3 * 14f)) + Vector3.up * (15f + i % 4 * 8f), Quaternion.LookRotation(Vector3.ProjectOnPlane(o.fwd.U(), Vector3.up)).eulerAngles.y + 25f * side, 1.7f + i % 3 * 0.4f, Palette.Players[i % 6], Palette.Paper);
            }
            // Nothing stands on the ground here: propellers and golden tanks carry the road.
            for (int i = 10; i < track.Count; i += 30)
            {
                var o = track.samples[i];
                if (o.ground == Ground.None || o.up.Y < 0.9f) continue;
                foreach (float s in new[] { -1f, 1f })
                {
                    var p = o.pos.U() + o.right.U() * (s * (o.half + Mathf.Max(o.shoulderL, o.shoulderR) + 1.1f)) - Vector3.up * 1.3f; var rot = Quaternion.LookRotation(Vector3.up, o.fwd.U());
                    bag.Box(p - o.right.U() * s * 0.6f, new Vector3(1.6f, 0.3f, 0.5f), Palette.Ink, Quaternion.LookRotation(o.fwd.U())); RaceProps.Propeller(bag, p, rot, 1.35f);
                }
                if (i / 30 % 4 == 0) RaceProps.Lamp(bag, lamps, o.pos.U() + o.right.U() * (o.half + o.shoulderR + 0.2f), Quaternion.LookRotation(-o.right.U()).eulerAngles.y, 4.4f);
            }
            for (int i = 0; i < 7; i++) { float a = i * 0.9f + 0.4f; RaceProps.Balloon(bag, c + new Vector3(Mathf.Cos(a) * site.reach * 1.05f, 16f + i % 3 * 12f, Mathf.Sin(a) * site.reach * 1.05f), 1.6f, Palette.Players[i % 6], i % 2 == 0 ? Palette.Paper : Palette.Accent); }
        }

        // ---- Goldgräberstollen: open pit with terraces, hoists and rails --------------------------

        static float Pit(float road, float away, float x, float z)
        {
            float rough = Noise(x, z, 19f, 2f), open = Noise(x, z, 80f, 11f), low = road - 0.6f + (rough - 0.45f) * Mathf.Min(1.6f, away * 0.12f);
            // Terraces: wide steps with steep faces, high on one side and lower on the other.
            float t = Mathf.Clamp01((away - 10f - 9f * rough) / 52f) * 5f, step = Mathf.Floor(t), rise = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.7f, 1f, t - step));
            return low + Mathf.Lerp(9f, 40f, Mathf.InverseLerp(0.3f, 0.7f, open)) * (step + rise) / 5f;
        }

        static Color Ore(Vector3 p, Vector3 n, float away)
        {
            float grain = Noise(p.x, p.z, 10f, 4f);
            if (n.y > 0.78f) return Color.Lerp(Palette.MineFloor, Palette.CanyonFloor, Mathf.Round(grain * 3f) / 3f * 0.6f);
            // Golden veins run through the walls.
            if (Noise(p.x + p.y * 2f, p.z - p.y, 7f, 13f) > 0.73f) return Palette.MineOre;
            return Mathf.FloorToInt((p.y + grain * 2f) / 2.6f) % 2 == 0 ? Palette.MineRock : Palette.MineRockDeep;
        }

        void Mine(MeshBag bag, MeshBag lamps)
        {
            RaceTheme.Mine.Apply();
            land = new RaceLand(track, 6f, 84f, 10f, Pit);
            land.Build(world, "Gelände", Ore);
            TrackMesh.Build(track, new TrackLook
            {
                road = Palette.Hex("#6d5a80"), roadAlt = Palette.Hex("#77638b"), line = Palette.Paper, curbA = Palette.Warn, curbB = Palette.Paper,
                dirt = Palette.IslePlank, dirtAlt = Palette.IslePlankDeep, shoulder = Palette.CanyonFloor, shoulderAlt = Palette.MineFloor,
                wall = Palette.IslePlank, wallAlt = Palette.IslePlankDeep, rail = Palette.Gold, side = Palette.RaceTimber, arrow = Palette.Accent, wallHeight = 0.8f
            }, world, land.Height);
            var random = new System.Random(43); float R(float a, float b) => a + (float)random.NextDouble() * (b - a);
            for (int i = 0; i < 90; i++) if (land.Spot(random, 4f, 44f, out var at)) { float s = R(1.2f, 4.2f); bag.Rock(at + Vector3.up * s * 0.15f, new Vector3(s, s * R(0.7f, 1.2f), s), i % 2 == 0 ? Palette.MineRock : Palette.MineRockDeep, Palette.CanyonSand, i); }
            for (int i = 0; i < 70; i++) if (land.Spot(random, 3.5f, 34f, out var at)) RaceProps.Crystal(bag, at, R(0.8f, 2.1f), i);
            // Hoist towers with a wheel on top.
            for (int i = 0, n = 0; i < 40 && n < 7; i++)
            {
                if (!land.Spot(random, 12f, 40f, out var at)) continue;
                n++; bag.Place(at - Vector3.up * 1.5f, R(0f, 360f), R(1f, 1.5f));
                foreach (float x in new[] { -1f, 1f }) foreach (float z in new[] { -1f, 1f }) bag.Box(new Vector3(x * 1.9f, 7f, z * 1.9f), new Vector3(0.5f, 14.4f, 0.5f), Palette.IslePlankDeep, Quaternion.Euler(z * -6f, 0f, x * 6f));
                for (int k = 1; k < 4; k++) { float w = 5f - k * 0.75f; bag.Box(new Vector3(0f, k * 3.6f, 0f), new Vector3(w, 0.35f, w), Palette.IslePlank); }
                bag.Box(new Vector3(0f, 14.2f, 0f), new Vector3(3f, 0.5f, 3f), Palette.IslePlank); bag.Arc(new Vector3(0f, 16.4f, 0f), Quaternion.identity, 1.9f, 0.2f, 0f, 360f, 16, Palette.Gold, Palette.GoldDeep, 5); for (int k = 0; k < 4; k++) bag.Box(new Vector3(0f, 16.4f, 0f), new Vector3(3.6f, 0.16f, 0.16f), Palette.GoldDeep, Quaternion.Euler(0f, 0f, k * 45f));
                foreach (float x in new[] { -0.8f, 0.8f }) bag.Box(new Vector3(x * 0.7f, 15.4f, x), new Vector3(0.3f, 2.2f, 0.3f), Palette.IslePlankDeep);
                bag.Box(new Vector3(1.9f, 9f, 0f), new Vector3(0.08f, 14f, 0.08f), Palette.Ink); bag.Home();
            }
            // Rails with full carts along the road, lanterns, and timber frames like in a gallery.
            for (int i = 24; i < track.Count; i += 52)
            {
                if (!Plain(i, 12)) continue;
                float side = i / 52 % 2 == 0 ? 1f : -1f; var o = track.samples[i]; float lat = side * (o.half + (side > 0f ? o.shoulderR : o.shoulderL) + 3f);
                Vector3 G(float s, float across) { var p = track.On(s, lat + across); p.y = land.Height(p.x, p.z) + 0.12f; return p; }
                for (int k = -5; k < 5; k++)
                {
                    float s = i * track.ds + k * 2f; Vector3 a = G(s, 0f), b = G(s + 2f, 0f), way = b - a; var q = Quaternion.LookRotation(way);
                    bag.Box(a + Vector3.up * 0.05f, new Vector3(1.9f, 0.12f, 0.4f), Palette.IslePlankDeep, q); foreach (float w in new[] { -0.6f, 0.6f }) bag.Box((a + b) / 2f + q * new Vector3(w, 0.2f, 0f), new Vector3(0.12f, 0.14f, way.magnitude), Palette.IsleSteel, q);
                }
                for (int k = 0; k < 3; k++)
                {
                    float s = i * track.ds - 5f + k * 2.7f; bag.Place(G(s, 0f) + Vector3.up * 0.3f, Quaternion.LookRotation(G(s + 1f, 0f) - G(s, 0f)));
                    bag.Box(new Vector3(0f, 0.75f, 0f), new Vector3(1.5f, 1f, 2.1f), k == 1 ? Palette.Pusher : Palette.Player(1), null, Palette.Ink); bag.Box(new Vector3(0f, 1.25f, 0f), new Vector3(1.65f, 0.14f, 2.25f), Palette.Gold); bag.Rock(new Vector3(0f, 1.3f, 0f), new Vector3(1.3f, 0.9f, 1.9f), Palette.GoldDeep, Palette.Accent, i + k);
                    foreach (float x in new[] { -0.7f, 0.7f }) foreach (float z in new[] { -0.6f, 0.6f }) bag.Prism(new Vector3(x - 0.06f, 0.2f, z), 0.28f, 0.28f, 0.12f, 8, Palette.Ink, null, Quaternion.Euler(0f, 0f, -90f));
                    bag.Home();
                }
                RaceProps.Lamp(bag, lamps, o.pos.U() - o.right.U() * (side * (o.half + (side > 0f ? o.shoulderL : o.shoulderR) + 0.3f)), Quaternion.LookRotation(o.right.U() * side).eulerAngles.y, 4.4f);
            }
            for (int i = 40, n = 0; i < track.Count && n < 18; i += 9)
            {
                if (i / 9 % 9 > 3 || !Plain(i, 8) || Mathf.Abs(track.Ahead(track.start, i * track.ds)) < 60f) continue;
                n++; var o = track.samples[i]; float w = o.half + Mathf.Max(o.shoulderL, o.shoulderR) + 0.7f; bag.Place(o.pos.U(), Quaternion.LookRotation(o.fwd.U())); lamps.Place(o.pos.U(), Quaternion.LookRotation(o.fwd.U()));
                foreach (float s in new[] { -1f, 1f }) { bag.Box(new Vector3(s * w, 3.4f, 0f), new Vector3(0.7f, 7.8f, 0.7f), Palette.IslePlankDeep); bag.Box(new Vector3(s * (w - 1.2f), 6.4f, 0f), new Vector3(0.45f, 3f, 0.45f), Palette.IslePlank, Quaternion.Euler(0f, 0f, s * 45f)); }
                bag.Box(new Vector3(0f, 7.4f, 0f), new Vector3(w * 2f + 1.8f, 0.8f, 0.8f), Palette.IslePlank); bag.Box(new Vector3(0f, 6.5f, 0f), new Vector3(0.1f, 1.1f, 0.1f), Palette.Ink); lamps.Box(new Vector3(0f, 5.8f, 0f), new Vector3(0.6f, 0.7f, 0.6f), Color.white); bag.Box(new Vector3(0f, 6.25f, 0f), new Vector3(0.8f, 0.2f, 0.8f), Palette.Gold);
                bag.Home(); lamps.Home();
            }
            Fx.Looping("Goldstaub", Camera.main.transform, new Vector3(30f, 14f, 30f), Palette.WithAlpha(Palette.MineOre, 0.7f), 12f, 2.4f, 0.7f, 0.12f, true, new Vector3(0.5f, 0.3f, 0f)).transform.localPosition = new Vector3(0f, 0f, 14f);
        }

        /// <summary>Ordinary flat road for some metres before and after, with nothing above it or built on it.</summary>
        bool Plain(int i, int around)
        {
            for (int k = -around; k <= around; k += 3)
            {
                var o = track.samples[track.Index((i + k) * track.ds)];
                if (o.ground != Ground.Road || o.bridge || o.effect != Effect.None || o.up.Y < 0.985f || Mathf.Abs(o.curve) > 0.012f) return false;
            }
            float s = i * track.ds; var p = track.samples[i].pos;
            foreach (var h in track.hammers) if (Mathf.Abs(track.Ahead(h.s, s)) < around + 5f) return false;
            foreach (var f in track.lucks) if (Mathf.Abs(track.Ahead(f.s, s)) < around + 5f) return false;
            for (int j = 0; j < track.Count; j += 3)
            {
                float dx = track.samples[j].pos.X - p.X, dz = track.samples[j].pos.Z - p.Z;
                if (Mathf.Abs(track.Ahead(s, j * track.ds)) > 40f && dx * dx + dz * dz < 22f * 22f) return false;
            }
            return true;
        }
    }
}

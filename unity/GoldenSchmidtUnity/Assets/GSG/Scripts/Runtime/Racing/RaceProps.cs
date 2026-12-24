using UnityEngine;

namespace GSG.Racing
{
    /// <summary>Scenery pieces both racing worlds use; all of them end up in a few combined meshes.</summary>
    public static class RaceProps
    {
        /// <summary>Arch over the road: two columns, a beam and a banner. The lights go into their own bag (own material).</summary>
        public static void Gate(MeshBag bag, MeshBag lights, RaceTrack track, float s, Color column, Color banner, float clear = 6.4f)
        {
            var spot = track.At(s); float w = spot.half + Mathf.Max(spot.shoulderL, spot.shoulderR) + 1.1f;
            var pos = spot.pos.U(); var rot = Quaternion.LookRotation(spot.fwd.U(), spot.up.U());
            bag.Place(pos, rot); lights.Place(pos, rot);
            foreach (float x in new[] { -w, w })
            {
                bag.Box(new Vector3(x, 0.4f, 0f), new Vector3(1.7f, 1.6f, 1.7f), Palette.Stone2); bag.Box(new Vector3(x, clear * 0.5f, 0f), new Vector3(0.95f, clear + 1f, 0.95f), column);
                bag.Box(new Vector3(x, clear + 1.1f, 0f), new Vector3(1.4f, 0.5f, 1.4f), Palette.Gold); bag.Prism(new Vector3(x, clear + 1.3f, 0f), 0.42f, 0f, 1.3f, 6, Palette.Gold);
                lights.Box(new Vector3(x - Mathf.Sign(x) * 0.5f, clear * 0.5f, 0f), new Vector3(0.12f, clear * 0.8f, 0.3f), Color.white);
            }
            bag.Box(new Vector3(0f, clear + 0.55f, 0f), new Vector3(w * 2f, 0.7f, 0.6f), column);
            bag.Box(new Vector3(0f, clear - 0.35f, 0f), new Vector3(w * 1.5f, 1.25f, 0.16f), banner);
            // Checker along the banner's edge.
            int n = Mathf.RoundToInt(w * 1.5f / 0.5f);
            for (int i = 0; i < n; i++) bag.Box(new Vector3((i - (n - 1) / 2f) * 0.5f, clear - 0.84f, 0f), new Vector3(0.5f, 0.27f, 0.2f), i % 2 == 0 ? Palette.Paper : Palette.Ink);
            lights.Box(new Vector3(0f, clear - 0.35f, 0f), new Vector3(w * 1.2f, 0.16f, 0.24f), Color.white);
            bag.Home(); lights.Home();
        }

        /// <summary>Checkered line across the road.</summary>
        public static void Checker(MeshBag bag, RaceTrack track, float s, float length = 2.4f)
        {
            float half = track.At(s).half; int n = Mathf.RoundToInt(half * 2f / 1.2f); float w = half * 2f / n;
            for (int r = 0; r < 2; r++)
                for (int i = 0; i < n; i++)
                {
                    float a = s + r * length / 2f, b = a + length / 2f, x0 = -half + i * w, x1 = x0 + w; var up = track.At(a).up.U();
                    bag.Quad(track.On(a, x0, 0.025f), track.On(a, x1, 0.025f), track.On(b, x1, 0.025f), track.On(b, x0, 0.025f), up, (i + r) % 2 == 0 ? Palette.Paper : Palette.Ink);
                }
        }

        public static void Balloon(MeshBag bag, Vector3 at, float size, Color a, Color b)
        {
            bag.Place(at, at.x * 3f, size);
            const int sides = 12;
            float[] r = { 0.35f, 1.6f, 2.5f, 2.7f, 2.2f, 1.1f, 0.05f }, y = { 0f, 1.1f, 2.5f, 3.9f, 5.2f, 6.1f, 6.4f };
            for (int k = 0; k + 1 < r.Length; k++)
                for (int i = 0; i < sides; i++)
                {
                    float p = i * Mathf.PI * 2f / sides, q = (i + 1) * Mathf.PI * 2f / sides;
                    Vector3 P(float w, int j) => new Vector3(Mathf.Cos(w) * r[j], y[j], Mathf.Sin(w) * r[j]);
                    bag.Quad(P(p, k), P(q, k), P(q, k + 1), P(p, k + 1), new Vector3(Mathf.Cos((p + q) / 2f), 0.1f, Mathf.Sin((p + q) / 2f)), i % 2 == 0 ? a : b);
                }
            bag.Box(new Vector3(0f, -1.5f, 0f), new Vector3(1f, 0.8f, 1f), Palette.IslePlank);
            foreach (float x in new[] { -0.42f, 0.42f }) foreach (float z in new[] { -0.42f, 0.42f }) bag.Box(new Vector3(x, -0.5f, z), new Vector3(0.05f, 1.4f, 0.05f), Palette.Ink);
            bag.Home();
        }

        /// <summary>No other part of the track passes below or above this place beside the road.</summary>
        public static bool Free(RaceTrack track, float s, Vector3 at, float radius)
        {
            for (int j = 0; j < track.Count; j += 3)
            {
                var p = track.samples[j].pos; float dx = p.X - at.x, dz = p.Z - at.z;
                if (dx * dx + dz * dz < radius * radius && Mathf.Abs(track.Ahead(s, j * track.ds)) > 45f) return false;
            }
            return true;
        }

        /// <summary>Stepped stand full of cheering fans; looks along the local z axis.</summary>
        public static void Stand(MeshBag bag, Vector3 at, Quaternion rot, int columns, int rows, int seed)
        {
            var random = new System.Random(seed);
            bag.Place(at, rot);
            for (int r = 0; r < rows; r++)
            {
                bag.Box(new Vector3(0f, 0.5f + r * 0.5f, -r * 1.1f), new Vector3(columns * 0.9f + 1f, 1f + r, 1.1f), r % 2 == 0 ? Palette.Stone2 : Palette.Wall, null, Palette.Stone);
                for (int c = 0; c < columns; c++)
                {
                    if (random.NextDouble() < 0.16) continue;
                    var shirt = Palette.Players[random.Next(Palette.Players.Length)]; float x = (c - (columns - 1) / 2f) * 0.9f + (float)random.NextDouble() * 0.2f, y = 1f + r, up = (float)random.NextDouble() * 0.25f;
                    bag.Box(new Vector3(x, y + 0.35f + up, -r * 1.1f), new Vector3(0.42f, 0.7f, 0.3f), shirt);
                    bag.Box(new Vector3(x, y + 0.88f + up, -r * 1.1f), new Vector3(0.3f, 0.32f, 0.3f), random.NextDouble() < 0.5 ? Palette.Hex("#f0c3a0") : Palette.Hex("#8a5a3c"));
                    if (random.NextDouble() < 0.4) foreach (float s in new[] { -0.26f, 0.26f }) bag.Box(new Vector3(x + s, y + 0.86f + up, -r * 1.1f), new Vector3(0.11f, 0.55f, 0.11f), shirt);
                }
            }
            bag.Home();
        }

        public static void Lamp(MeshBag bag, MeshBag lights, Vector3 at, float yaw, float height = 5f)
        {
            bag.Place(at, yaw); lights.Place(at, yaw);
            bag.Prism(Vector3.zero, 0.34f, 0.24f, 0.7f, 6, Palette.Stone2); bag.Box(new Vector3(0f, height / 2f, 0f), new Vector3(0.18f, height, 0.18f), Palette.Ink);
            bag.Box(new Vector3(0f, height, 0.6f), new Vector3(0.14f, 0.14f, 1.4f), Palette.Ink); bag.Prism(new Vector3(0f, height - 0.35f, 1.2f), 0.4f, 0.12f, 0.35f, 6, Palette.Gold);
            lights.Box(new Vector3(0f, height - 0.5f, 1.2f), new Vector3(0.36f, 0.3f, 0.36f), Color.white);
            bag.Home(); lights.Home();
        }

        public static void Flag(MeshBag bag, Vector3 at, float yaw, Color color, float height = 5.5f)
        {
            bag.Place(at, yaw);
            bag.Box(new Vector3(0f, height / 2f, 0f), new Vector3(0.12f, height, 0.12f), Palette.Stone);
            bag.Quad(new Vector3(0.06f, height, 0f), new Vector3(1.9f, height - 0.35f, 0.25f), new Vector3(1.9f, height - 1.35f, 0.25f), new Vector3(0.06f, height - 1.5f, 0f), Vector3.back, color);
            bag.Quad(new Vector3(0.06f, height, 0.02f), new Vector3(1.9f, height - 0.35f, 0.27f), new Vector3(1.9f, height - 1.35f, 0.27f), new Vector3(0.06f, height - 1.5f, 0.02f), Vector3.forward, color);
            bag.Prism(new Vector3(0f, height, 0f), 0.16f, 0f, 0.35f, 6, Palette.Gold);
            bag.Home();
        }

        /// <summary>Raw gold: a few leaning crystals.</summary>
        public static void Crystal(MeshBag bag, Vector3 at, float size, int seed) => Crystal(bag, at, size, seed, Palette.Gold, Palette.GoldDeep, Palette.Accent);
        public static void Crystal(MeshBag bag, Vector3 at, float size, int seed, Color light, Color deep, Color tip)
        {
            var random = new System.Random(seed);
            bag.Place(at, seed * 47f, size);
            for (int i = 0; i < 5; i++)
            {
                float a = i * 72f + (float)random.NextDouble() * 30f, lean = i == 0 ? 4f : 24f + (float)random.NextDouble() * 16f, h = i == 0 ? 2.2f : 0.9f + (float)random.NextDouble() * 0.8f;
                var rot = Quaternion.Euler(0f, a, 0f) * Quaternion.Euler(lean, 0f, 0f);
                bag.Prism(rot * new Vector3(0f, -0.2f, 0f), 0.3f, 0.34f, h, 5, i % 2 == 0 ? light : deep, tip, rot); bag.Prism(rot * new Vector3(0f, h - 0.2f, 0f), 0.34f, 0f, 0.5f, 5, tip, null, rot);
            }
            bag.Home();
        }

        public static void Pine(MeshBag bag, Vector3 at, float size, int seed, Color green, Color snow)
        {
            bag.Place(at, seed * 53f, size);
            bag.Prism(new Vector3(0f, -0.4f, 0f), 0.24f, 0.2f, 1.3f, 5, Palette.IslePlankDeep);
            for (int i = 0; i < 3; i++) { float r = 1.55f - i * 0.42f, y = 0.8f + i * 1.05f; bag.Prism(new Vector3(0f, y, 0f), r, 0f, 1.75f, 6, i % 2 == 0 ? green : Color.Lerp(green, snow, 0.18f), null, null, i * 0.5f); bag.Prism(new Vector3(0f, y + 0.72f, 0f), r * 0.62f, 0f, 1.12f, 6, snow, null, null, i * 0.5f); }
            bag.Home();
        }

        /// <summary>A low-poly cloud out of three flat lumps.</summary>
        public static void Cloud(MeshBag bag, Vector3 at, float size, int seed)
        {
            for (int i = 0; i < 3; i++)
            {
                float a = seed * 1.7f + i * 2.1f, r = i == 0 ? 0f : 0.62f;
                bag.Rock(at + new Vector3(Mathf.Cos(a) * r, i == 0 ? 0.1f : -0.06f, Mathf.Sin(a) * r) * size, new Vector3(1.6f, 0.95f, 1.4f) * (size * (i == 0 ? 1f : 0.72f)), Color.Lerp(Palette.CloudShade, Palette.Cloud, 0.55f), Palette.Cloud, seed * 3 + i);
            }
        }

        /// <summary>Airship: ribbed hull, golden nose, gondola, fins and propellers.</summary>
        public static void Airship(MeshBag bag, Vector3 at, float yaw, float size, Color a, Color b)
        {
            bag.Place(at, yaw, size); const int sides = 12;
            float[] z = { -6f, -4.6f, -2.2f, 0.6f, 3.2f, 5.2f, 6.2f }, r = { 0.25f, 1.25f, 2.1f, 2.35f, 1.9f, 0.95f, 0.1f };
            for (int k = 0; k + 1 < z.Length; k++)
                for (int i = 0; i < sides; i++)
                {
                    float p = i * Mathf.PI * 2f / sides, q = (i + 1) * Mathf.PI * 2f / sides;
                    Vector3 P(float w, int j) => new Vector3(Mathf.Cos(w) * r[j], Mathf.Sin(w) * r[j], z[j]);
                    bag.Quad(P(p, k), P(q, k), P(q, k + 1), P(p, k + 1), new Vector3(Mathf.Cos((p + q) / 2f), Mathf.Sin((p + q) / 2f), 0f), k == 5 ? Palette.Gold : i % 2 == 0 ? a : b);
                }
            for (int i = 0; i < 4; i++) { var q = Quaternion.Euler(0f, 0f, 45f + i * 90f); bag.Box(q * new Vector3(0f, 1.5f, -5f), new Vector3(0.12f, 2f, 1.7f), Palette.Gold, q); }
            bag.Box(new Vector3(0f, -2.75f, 0.4f), new Vector3(1.1f, 0.9f, 3.4f), Palette.IslePlank, null, Palette.IslePlankDeep); bag.Box(new Vector3(0f, -2.5f, 0.4f), new Vector3(1.2f, 0.18f, 3.6f), Palette.Gold);
            foreach (float s in new[] { -1f, 1f }) { bag.Box(new Vector3(s * 1.1f, -2.6f, -1f), new Vector3(1.2f, 0.12f, 0.2f), Palette.Ink); Propeller(bag, new Vector3(s * 1.7f, -2.6f, -1f), Quaternion.identity, 0.8f); }
            bag.Home();
        }

        public static void Propeller(MeshBag bag, Vector3 at, Quaternion rot, float r)
        {
            bag.Prism(at - rot * Vector3.forward * 0.3f * r, 0.26f * r, 0.2f * r, 0.7f * r, 7, Palette.Gold, Palette.GoldDeep, rot * Quaternion.Euler(90f, 0f, 0f));
            for (int i = 0; i < 3; i++) { var q = rot * Quaternion.Euler(0f, 0f, i * 120f) * Quaternion.Euler(0f, 24f, 0f); bag.Box(at + rot * Quaternion.Euler(0f, 0f, i * 120f) * new Vector3(0f, 0.6f * r, -0.36f * r), new Vector3(0.24f, 1f, 0.05f) * r, Palette.Paper, q); }
        }

        public static void Palm(MeshBag bag, Vector3 at, float size, int seed)
        {
            var random = new System.Random(seed); float yaw = (float)random.NextDouble() * 360f;
            bag.Place(at, yaw, size);
            Vector3 p = new Vector3(0f, -0.3f, 0f); float lean = 6f + (float)random.NextDouble() * 10f;
            for (int i = 0; i < 5; i++) { var rot = Quaternion.Euler(lean * i * 0.5f, 0f, 0f); bag.Prism(p, 0.24f - i * 0.02f, 0.18f - i * 0.02f, 1.05f, 6, i % 2 == 0 ? Palette.IslePlank : Palette.IslePlankDeep, null, rot); p += rot * Vector3.up; }
            for (int i = 0; i < 7; i++)
            {
                var rot = Quaternion.Euler(0f, i * 51.4f + 8f, 0f); Vector3 a = p, right = rot * Vector3.right, fwd = rot * Vector3.forward;
                Vector3 mid = p + fwd * 1.3f + Vector3.up * 0.35f, tip = p + fwd * 2.5f - Vector3.up * 0.75f; var c = i % 2 == 0 ? Palette.IslePalm : Palette.IsleGrassDeep;
                foreach (float s in new[] { -1f, 1f })
                {
                    var edge = mid + right * (s * 0.5f) - Vector3.up * 0.2f; var up = Vector3.up + right * s * 0.4f;
                    bag.Tri(a, mid, edge, up, c); bag.Tri(mid, tip, edge, up, c); bag.Tri(a, mid, edge, -up, Palette.IsleGrassDeep); bag.Tri(mid, tip, edge, -up, Palette.IsleGrassDeep);
                }
            }
            bag.Prism(p + new Vector3(0.18f, -0.28f, 0f), 0.14f, 0.1f, 0.2f, 6, Palette.GoldDeep); bag.Prism(p + new Vector3(-0.14f, -0.3f, 0.1f), 0.14f, 0.1f, 0.2f, 6, Palette.GoldDeep);
            bag.Home();
        }
    }
}

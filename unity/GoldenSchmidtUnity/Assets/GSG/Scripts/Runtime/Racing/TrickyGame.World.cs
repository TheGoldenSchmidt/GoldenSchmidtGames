using System.Collections.Generic;
using UnityEngine;

namespace GSG.Racing
{
    public partial class TrickyGame
    {
        Transform world;
        RaceLand land;
        Material padGlow, finishGlow;
        readonly List<Material> gateGlow = new();
        readonly List<float> gateFlash = new();

        static Material Light(Color c, float strength)
        {
            var m = new Material(Kit.Toon(c, 0f, 0f, c * strength)) { name = "Licht" };
            return m;
        }

        /// <summary>Everything that belongs to the race itself, in the world the track asks for.</summary>
        void BuildWorld()
        {
            world = new GameObject("Welt").transform;
            var bag = new MeshBag(120f); var lamps = new MeshBag();
            if (track.theme == RaceTracks.NeonWorld) Neon(bag, lamps); else if (track.theme == RaceTracks.FrostWorld) Frost(bag, lamps); else Canyon(bag, lamps);
            padGlow = TrackMesh.Pads(track, world, Palette.Accent, Palette.BarLow);
            TrackParts.Build(track, world);
            Gates(bag);
            Arena(bag, lamps);
            bag.Build(world, "Kulisse");
            lamps.Build(world, "Lampen", Light(track.theme == RaceTracks.NeonWorld ? Palette.Rune : Palette.LavaGlow, 1.6f), false);
        }

        /// <summary>The golden canyon at dusk, grown around the track.</summary>
        void Canyon(MeshBag bag, MeshBag lamps)
        {
            land = new RaceLand(track, 9f, 120f, 24f, Shape);
            land.Build(world, "Gelände", Paint);
            TrackMesh.Build(track, new TrackLook
            {
                road = Palette.RaceRoad, roadAlt = Palette.RaceRoadAlt, line = Palette.Paper, curbA = Palette.Pusher, curbB = Palette.Paper,
                dirt = Palette.CanyonFloor, dirtAlt = Color.Lerp(Palette.CanyonFloor, Palette.CanyonRed, 0.18f), shoulder = Palette.CanyonSand, shoulderAlt = Palette.CanyonFloor,
                wall = Palette.Wall, wallAlt = Color.Lerp(Palette.Wall, Palette.Night, 0.3f), rail = Palette.Gold, side = Palette.RaceTimber, arrow = Palette.Accent, wallHeight = 1.15f,
                ice = Palette.Ice, iceAlt = Palette.IceAlt
            }, world, land.Height);
            River(new Color(3.6f, 2.1f, 0.5f), new Color(0.75f, 0.3f, 0.05f));
            Tunnel(bag, Palette.CanyonPlum, Palette.CanyonRed, Palette.CanyonOrange, Palette.CanyonCream);
            Props(bag, lamps);
            Fx.Looping("Goldstaub", Camera.main.transform, new Vector3(30f, 16f, 30f), Palette.WithAlpha(Palette.LavaGlow, 0.7f), 14f, 2.4f, 0.8f, 0.12f, true, new Vector3(0.6f, 0.4f, 0f)).transform.localPosition = new Vector3(0f, 0f, 16f);
        }

        static float Noise(float x, float z, float size, float seed) => Mathf.PerlinNoise(x / size + 100f + seed, z / size + 100f + seed * 3f);

        /// <summary>Flat beside the road, then stepped canyon walls of very different height.</summary>
        static float Shape(float road, float away, float x, float z)
        {
            float low = road - 0.8f - Mathf.Min(away, 10f) * 0.05f;
            float open = Noise(x, z, 95f, 1f), rough = Noise(x, z, 26f, 5f);
            float t = Mathf.Clamp01((away - 11f - 16f * rough) / 40f) * 4f, step = Mathf.Floor(t), rise = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.62f, 1f, t - step));
            float wall = Mathf.Lerp(2f, 44f, Mathf.InverseLerp(0.28f, 0.72f, open));
            return low + wall * (step + rise) / 4f + (rough - 0.5f) * Mathf.Min(3f, away * 0.08f);
        }

        static Color Paint(Vector3 p, Vector3 n, float away)
        {
            float grain = Noise(p.x, p.z, 13f, 9f);
            if (n.y > 0.8f) return Color.Lerp(Palette.CanyonSand, Palette.CanyonFloor, Mathf.Round(grain * 4f) / 4f);
            int band = Mathf.FloorToInt((p.y + grain * 3f) / 3.1f);
            return (((band % 5) + 5) % 5) switch { 0 => Palette.CanyonRed, 1 => Palette.CanyonOrange, 2 => Palette.CanyonCream, 3 => Palette.CanyonOrange, _ => Palette.CanyonPlum };
        }

        /// <summary>Molten gold runs through the side arms the car jumps over.</summary>
        void River(Color hot, Color crust)
        {
            var gold = new Material(Resources.Load<Material>("GSG/Materials/Lava")) { name = "Goldfluss" };
            gold.SetColor("_HotColor", hot); gold.SetColor("_CrustColor", crust); gold.SetFloat("_Scale", 7f); gold.SetVector("_Flow", new Vector4(0.25f, 0.1f, 0f, 0f));
            for (int i = 1; i < track.Count; i++)
            {
                if (track.samples[i].ground != Ground.None || track.samples[i - 1].ground == Ground.None) continue;
                int e = i; while (e < track.Count && track.samples[e].ground == Ground.None) e++;
                ref readonly var m = ref track.samples[(i + e) / 2];
                var bag = new MeshBag(); float along = (e - i) * 0.5f + 34f, across = 150f, y = Mathf.Min(track.samples[i - 1].pos.Y, track.samples[Mathf.Min(e, track.Count - 1)].pos.Y) - 23.4f;
                bag.Place(new Vector3(m.pos.X, y, m.pos.Z), Quaternion.LookRotation(Vector3.ProjectOnPlane(m.fwd.U(), Vector3.up)));
                bag.Quad(new Vector3(-across, 0f, -along), new Vector3(across, 0f, -along), new Vector3(across, 0f, along), new Vector3(-across, 0f, along), Vector3.up, Color.white);
                bag.Build(world, "Goldfluss", gold, false);
            }
        }

        void Gates(MeshBag bag)
        {
            foreach (float s in track.checkpoints)
            {
                var lights = new MeshBag(); var glow = Light(Palette.Door, 1.5f);
                RaceProps.Gate(bag, lights, track, s, Palette.Wall, Palette.Door);
                lights.Build(world, "Torlicht", glow, false);
                gateGlow.Add(glow); gateFlash.Add(0f);
            }
            var start = new MeshBag();
            RaceProps.Gate(bag, start, track, track.start + 5f, Palette.Wall, Palette.Accent);
            start.Build(world, "Startlicht", Light(Palette.Accent, 1.4f), false);
            RaceProps.Checker(bag, track, track.start + 3f); RaceProps.Checker(bag, track, track.finish, 4f);
        }

        /// <summary>Rock pipe around the dirt stretch with neon rings.</summary>
        void Tunnel(MeshBag bag, Color inside, Color rock, Color rockAlt, Color rim)
        {
            var pink = new MeshBag(); var cyan = new MeshBag(); int count = 0;
            for (int i = 2; i + 4 < track.Count; i += 4)
            {
                if (track.samples[i].zone != RaceTracks.Tunnel || track.samples[i + 4].zone != RaceTracks.Tunnel) continue;
                var a = track.samples[i]; var b = track.samples[i + 4]; const int sides = 7;
                Vector3 P(TrackSample o, int at, int k, float grow)
                {
                    float w = Mathf.PI * k / sides, r = o.half + 1.6f + grow + 0.5f * Noise(at + k * 9f, k * 7f, 6f, 2f);
                    return o.pos.U() + o.right.U() * (Mathf.Cos(w) * r) + Vector3.up * (Mathf.Sin(w) * r * 0.92f - 0.8f);
                }
                for (int k = 0; k < sides; k++)
                {
                    Vector3 pa = P(a, i, k, 0f), pb = P(a, i, k + 1, 0f), pc = P(b, i + 4, k + 1, 0f), pd = P(b, i + 4, k, 0f), mid = (pa + pb + pc + pd) / 4f, core = (a.pos.U() + b.pos.U()) / 2f + Vector3.up * 3f;
                    bag.Quad(pa, pb, pc, pd, core - mid, (k + i / 4) % 2 == 0 ? inside : Color.Lerp(inside, Palette.Night, 0.35f));
                    Vector3 oa = P(a, i, k, 2.2f), ob = P(a, i, k + 1, 2.2f), oc = P(b, i + 4, k + 1, 2.2f), od = P(b, i + 4, k, 2.2f);
                    bag.Quad(oa, ob, oc, od, mid - core, (k + i / 4) % 3 == 0 ? rock : rockAlt);
                    bool first = track.samples[Mathf.Max(0, i - 4)].zone != RaceTracks.Tunnel, last = i + 8 >= track.Count || track.samples[i + 8].zone != RaceTracks.Tunnel;
                    if (first) bag.Quad(pa, pb, ob, oa, -a.fwd.U(), rim);
                    if (last) bag.Quad(pd, pc, oc, od, b.fwd.U(), rim);
                }
                if (i / 4 % 4 == 0)
                    (count++ % 2 == 0 ? pink : cyan).Arc(a.pos.U() - Vector3.up * 0.4f, Quaternion.LookRotation(a.fwd.U(), a.up.U()), a.half + 0.95f, 0.13f, 4f, 176f, 14, Color.white, null, 5);
            }
            pink.Build(world, "Neon rosa", Light(Palette.Door, 1.8f), false); cyan.Build(world, "Neon türkis", Light(Palette.Rune, 1.6f), false);
        }

        void Props(MeshBag bag, MeshBag lamps)
        {
            var random = new System.Random(11);
            for (int i = 0; i < 150; i++)
            {
                if (!land.Spot(random, 7f, 62f, out var at)) continue;
                float size = 1.5f + (float)random.NextDouble() * 5f;
                bag.Rock(at + Vector3.up * size * 0.2f, new Vector3(size, size * (0.7f + (float)random.NextDouble()), size), i % 3 == 0 ? Palette.CanyonPlum : Palette.CanyonRed, Palette.CanyonCream, i);
            }
            // Rock needles: tall silhouettes against the evening sky.
            for (int i = 0; i < 26; i++)
            {
                if (!land.Spot(random, 24f, 105f, out var at)) continue;
                float h = 16f + (float)random.NextDouble() * 30f, w = 3.5f + (float)random.NextDouble() * 5f, y = at.y - 3f; int parts = 5;
                for (int k = 0; k < parts; k++)
                {
                    float r0 = w * (1f - 0.13f * k) * (k % 2 == 0 ? 1f : 0.82f);
                    bag.Prism(new Vector3(at.x, y, at.z), r0, r0 * 0.94f, h / parts, 7, k switch { 0 => Palette.CanyonPlum, 1 => Palette.CanyonRed, 2 => Palette.CanyonOrange, 3 => Palette.CanyonCream, _ => Palette.CanyonRed }, Palette.CanyonSand, null, i * 0.3f + k * 0.2f);
                    y += h / parts;
                }
            }
            for (int i = 0; i < 46; i++) if (land.Spot(random, 7f, 28f, out var at)) RaceProps.Crystal(bag, at, 0.8f + (float)random.NextDouble() * 1.6f, i);
            for (int i = 0; i < 60; i++)
            {
                if (!land.Spot(random, 5f, 34f, out var at)) continue;
                // Cactus: a column with two arms.
                bag.Place(at - Vector3.up * 0.2f, i * 61f, 0.8f + (float)random.NextDouble());
                bag.Prism(Vector3.zero, 0.36f, 0.3f, 2.6f, 7, Palette.IslePalm, Palette.IsleGrass);
                foreach (float s in new[] { -1f, 1f }) { bag.Box(new Vector3(s * 0.55f, 1.2f + s * 0.25f, 0f), new Vector3(0.8f, 0.3f, 0.3f), Palette.IslePalm); bag.Prism(new Vector3(s * 0.85f, 1.15f + s * 0.25f, 0f), 0.2f, 0.16f, 0.95f, 6, Palette.IslePalm, Palette.IsleGrass); }
                bag.Home();
            }
            for (int i = 20; i < track.Count; i += 26)
            {
                var o = track.samples[i];
                if (o.zone != RaceTracks.Mine && o.zone != RaceTracks.Plateau && o.zone != RaceTracks.Arena) continue;
                foreach (float side in new[] { -1f, 1f })
                    RaceProps.Lamp(bag, lamps, o.pos.U() + o.right.U() * (side * (o.half + 1.5f)) - Vector3.up * 0.4f, Quaternion.LookRotation(-o.right.U() * side).eulerAngles.y);
            }
            for (int i = 0; i < 9; i++)
            {
                var o = track.samples[(int)(track.Count * (i + 0.6f) / 9.5f)]; float side = i % 2 == 0 ? 1f : -1f;
                RaceProps.Balloon(bag, o.pos.U() + new Vector3(o.right.X, 0f, o.right.Z) * (side * (60f + i * 9f)) + Vector3.up * (34f + i % 3 * 12f), 1.8f, Palette.Players[i % 6], i % 2 == 0 ? Palette.Paper : Palette.Accent);
            }
        }

        void Arena(MeshBag bag, MeshBag lamps)
        {
            // The golden finish ring and the stands on both sides of the landing.
            var at = track.At(track.finish); var rot = Quaternion.LookRotation(at.fwd.U(), at.up.U()); var ring = new MeshBag();
            bag.Arc(at.pos.U() + Vector3.up * 3f, rot, at.half + 3.6f, 0.95f, 0f, 360f, 40, Palette.Gold, Palette.GoldDeep, 8);
            ring.Arc(at.pos.U() + Vector3.up * 3f, rot, at.half + 2.4f, 0.16f, 0f, 360f, 40, Color.white, null, 5);
            finishGlow = Light(Palette.Rune, 1.8f);
            ring.Build(world, "Zielring", finishGlow, false);
            for (int k = 0; k < 5; k++)
                foreach (float side in new[] { -1f, 1f })
                {
                    float s = track.finish - 52f + k * 24f; var o = track.At(s);
                    var p = o.pos.U() + o.right.U() * (side * (o.half + 5.5f)) - Vector3.up * 0.7f; var look = Quaternion.LookRotation(-o.right.U() * side);
                    if (RaceProps.Free(track, s, p, 21f)) RaceProps.Stand(bag, p, look, 20, 5, k * 2 + (side > 0f ? 1 : 0));
                    RaceProps.Flag(bag, o.pos.U() + track.At(s + 12f).fwd.U() * 12f + o.right.U() * (side * (o.half + 2.4f)) - Vector3.up * 0.5f, look.eulerAngles.y + 90f, Palette.Players[(k * 2 + (side > 0f ? 1 : 0)) % 6]);
                }
        }

        void Flash(int gate) { if (gate >= 0 && gate < gateFlash.Count) gateFlash[gate] = 1f; }

        void PulseWorld()
        {
            float t = Fx.Reduced ? 0.7f : 0.55f + 0.45f * Mathf.Sin(Time.time * 7f);
            if (padGlow) padGlow.SetColor("_EmissionColor", Palette.BarLow * (0.6f + 1.4f * t));
            if (finishGlow) finishGlow.SetColor("_EmissionColor", Palette.Rune * (1.2f + 0.9f * t));
            for (int i = 0; i < gateGlow.Count; i++)
            {
                bool done = i < run.next; var c = done ? Palette.TileSafe : Palette.Door;
                gateFlash[i] = Mathf.MoveTowards(gateFlash[i], 0f, Time.deltaTime * 1.2f);
                gateGlow[i].SetColor("_BaseColor", c); gateGlow[i].SetColor("_EmissionColor", c * (1.4f + 3f * gateFlash[i]));
            }
        }
    }
}

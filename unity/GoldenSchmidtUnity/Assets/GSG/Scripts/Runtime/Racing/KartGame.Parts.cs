using System.Collections.Generic;
using UnityEngine;

namespace GSG.Racing
{
    /// <summary>The parts of the kart tracks: what they look like and how they move with the clock of the race.</summary>
    public partial class KartGame
    {
        readonly List<(Transform t, Belt belt, float at)> chevrons = new();
        readonly List<(Transform wheel, Material plate, LuckField field, int[] shown)> wheels = new();
        readonly List<(Transform t, float[] dip)> drums = new();
        readonly List<(Transform t, Barrel barrel)> rollers = new();
        readonly List<(Transform t, Stretch barrel)> guns = new();
        const float ChevronStep = 4f;

        static Color LuckTint(LuckFace f) => f switch { LuckFace.Turbo => Palette.Warn, LuckFace.Coins => Palette.Accent, LuckFace.Item => Palette.Rune, _ => Palette.Stone2 };
        static Material Glow(Color c, float strength) => new(Kit.Toon(c, 0f, 0f, c * strength)) { name = "Bauteillicht" };

        void BuildParts()
        {
            var bag = new MeshBag(90f);
            Plates();
            foreach (var b in track.belts) Conveyor(bag, b);
            foreach (var f in track.lucks) Wheel(bag, f);
            foreach (var d in track.trampolines) Drum(d);
            foreach (var r in track.barrels) Rollers(bag, r);
            foreach (var f in track.forks) Island(bag, f);
            foreach (var x in track.stretches) { if (x.part == Part.Cannon) Gun(bag, x); else if (x.part == Part.Glider) Start(bag, x); }
            bag.Build(world, "Bauteile");
        }

        // ---- turbo plate: a golden frame with rungs, softer and longer than the boost of Tricky Tracks ------

        void Plates()
        {
            var frame = new MeshBag(120f); var rungs = new MeshBag();
            foreach (var pad in track.pads)
            {
                float w = pad.half; int n = Mathf.Max(3, Mathf.RoundToInt(pad.length / 1.1f)); float step = pad.length / n;
                Vector3 P(float s, float lat, float h) => track.On(s, pad.lat + lat, h);
                for (int i = 0; i < n; i++)
                {
                    float a = pad.s + i * step, b = a + step; var up = track.At(a).up.U(); var side = track.At(a).right.U();
                    frame.Quad(P(a, -w, 0.03f), P(a, w, 0.03f), P(b, w, 0.03f), P(b, -w, 0.03f), up, Palette.Hex("#3a2a6a"));
                    foreach (float s in new[] { -1f, 1f }) { frame.Quad(P(a, s * w, 0.14f), P(a, s * (w + 0.28f), 0.14f), P(b, s * (w + 0.28f), 0.14f), P(b, s * w, 0.14f), up, Palette.Gold); frame.Quad(P(a, s * (w + 0.28f), 0f), P(a, s * (w + 0.28f), 0.14f), P(b, s * (w + 0.28f), 0.14f), P(b, s * (w + 0.28f), 0f), side * s, Palette.GoldDeep); }
                    // Rounded rungs, bent forwards in the middle.
                    float m = a + step * 0.2f, thick = step * 0.42f, k = w * 0.84f;
                    foreach (float s in new[] { -1f, 1f }) rungs.Quad(P(m, s * k, 0.07f), P(m + step * 0.5f, 0f, 0.07f), P(m + step * 0.5f + thick, 0f, 0.07f), P(m + thick, s * k, 0.07f), up, Color.white);
                }
            }
            frame.Build(world, "Turboplatten", null, false);
            padGlow = Glow(Palette.Rune, 1.2f); rungs.Build(world, "Turbosprossen", padGlow, false);
        }

        // ---- conveyor belts ----------------------------------------------------------------------

        void Conveyor(MeshBag bag, Belt b)
        {
            Vector3 P(float s, float lat, float h) => track.On(s, b.lat + lat, h); var edge = b.push > 0f ? Palette.TileSafe : Palette.Pusher;
            for (float s = b.s; s < b.s + b.length; s += 2f)
            {
                float e = Mathf.Min(s + 2f, b.s + b.length); var up = track.At(s).up.U();
                bag.Quad(P(s, -b.half, 0.04f), P(s, b.half, 0.04f), P(e, b.half, 0.04f), P(e, -b.half, 0.04f), up, (int)((s - b.s) / 2f) % 2 == 0 ? Palette.Belt : Color.Lerp(Palette.Belt, Palette.Ink, 0.2f));
                foreach (float q in new[] { -1f, 1f }) bag.Quad(P(s, q * b.half, 0.1f), P(s, q * (b.half - 0.22f), 0.1f), P(e, q * (b.half - 0.22f), 0.1f), P(e, q * b.half, 0.1f), up, edge);
            }
            foreach (float s in new[] { b.s, b.s + b.length }) { var o = track.At(s); bag.Place(P(s, 0f, 0f), track.Facing(s)); bag.Prism(new Vector3(-b.half, 0f, 0f), 0.16f, 0.16f, b.half * 2f, 8, Palette.Gold, null, Quaternion.Euler(0f, 0f, -90f)); bag.Home(); }
            for (float at = 0f; at + ChevronStep <= b.length; at += ChevronStep)
            {
                bool with = b.push > 0f;
                var go = Cast(with ? "Pfeil vor" : "Pfeil zurück", false, m =>
                {
                    var c = with ? Palette.TileSafe : Palette.BarLow; float d = with ? 1f : -1f;
                    foreach (float q in new[] { -1f, 1f }) m.Quad(new Vector3(q * 1.9f, 0f, -0.7f * d), new Vector3(0f, 0f, 0.5f * d), new Vector3(0f, 0f, 1.4f * d), new Vector3(q * 1.9f, 0f, 0.2f * d), Vector3.up, c);
                });
                chevrons.Add((go.transform, b, at));
            }
        }

        // ---- luck field: the wheel above shows what the plate gives right now ---------------------------

        static void Sign(MeshBag m, LuckFace face, Vector3 at, Quaternion q)
        {
            void Box(float x, float y, float w, float h, Color c, float turn = 0f, float z = 0.02f) => m.Box(at + q * new Vector3(x, y, -z), new Vector3(w, h, 0.05f), c, q * Quaternion.Euler(0f, 0f, turn));
            Box(0f, 0f, 2.5f, 1.2f, LuckTint(face), 0f, 0f);
            switch (face)
            {
                case LuckFace.Turbo: foreach (float x in new[] { -0.45f, 0.35f }) { Box(x, 0.17f, 0.62f, 0.2f, Palette.Paper, -42f, 0.05f); Box(x, -0.17f, 0.62f, 0.2f, Palette.Paper, 42f, 0.05f); } break;
                case LuckFace.Coins: foreach (float x in new[] { -0.62f, 0f, 0.62f }) { m.Prism(at + q * new Vector3(x, 0f, -0.02f), 0.36f, 0.36f, 0.08f, 12, Palette.GoldDeep, Palette.Paper, q * Quaternion.Euler(-90f, 0f, 0f)); Box(x, 0f, 0.1f, 0.34f, Palette.GoldDeep, 0f, 0.12f); } break;
                case LuckFace.Item: Box(0f, 0.36f, 0.5f, 0.15f, Palette.Paper, 0f, 0.05f); Box(0.24f, 0.2f, 0.15f, 0.34f, Palette.Paper, 0f, 0.05f); Box(0.06f, 0.02f, 0.36f, 0.15f, Palette.Paper, 0f, 0.05f); Box(-0.02f, -0.12f, 0.15f, 0.2f, Palette.Paper, 0f, 0.05f); Box(-0.02f, -0.4f, 0.17f, 0.16f, Palette.Paper, 0f, 0.05f); break;
                default: Box(0f, 0f, 1.05f, 0.2f, Palette.Ink, 45f, 0.05f); Box(0f, 0f, 1.05f, 0.2f, Palette.Ink, -45f, 0.05f); break;
            }
        }

        void Wheel(MeshBag bag, LuckField f)
        {
            float mid = f.s + f.length / 2f; var rot = track.Facing(mid); var plate = new MeshBag(); plate.Place(track.On(mid, f.lat, 0.05f), rot); bag.Place(track.On(mid, f.lat), rot);
            plate.Quad(new Vector3(-f.half, 0f, -f.length / 2f), new Vector3(f.half, 0f, -f.length / 2f), new Vector3(f.half, 0f, f.length / 2f), new Vector3(-f.half, 0f, f.length / 2f), Vector3.up, Color.white);
            foreach (float q in new[] { -1f, 1f }) { bag.Box(new Vector3(q * (f.half + 0.12f), 0.05f, 0f), new Vector3(0.24f, 0.14f, f.length + 0.4f), Palette.Gold); bag.Box(new Vector3(0f, 0.05f, q * (f.length / 2f + 0.1f)), new Vector3(f.half * 2f, 0.12f, 0.2f), Palette.Gold); bag.Box(new Vector3(q * (f.half - 0.12f), 2.1f, f.length / 2f), new Vector3(0.18f, 4.2f, 0.18f), Palette.Gold); }
            bag.Home();
            var glow = new Material(Kit.Toon(Palette.Rune, 0f, 0f, Palette.Rune * 0.6f)) { name = "Glücksfeld" }; plate.Build(world, "Glücksfeld", glow, false);
            var wheel = Cast("Glücksrad", true, m =>
            {
                m.Prism(new Vector3(-1.36f, 0f, 0f), 0.86f, 0.86f, 0.14f, 12, Palette.Gold, Palette.GoldDeep, Quaternion.Euler(0f, 0f, -90f)); m.Prism(new Vector3(1.22f, 0f, 0f), 0.86f, 0.86f, 0.14f, 12, Palette.Gold, Palette.GoldDeep, Quaternion.Euler(0f, 0f, -90f));
                for (int i = 0; i < 4; i++) { var q = Quaternion.Euler(-90f * i, 0f, 0f); Sign(m, (LuckFace)i, q * new Vector3(0f, 0f, -0.6f), q); }
            });
            wheel.transform.SetPositionAndRotation(track.On(mid, f.lat, 3.6f) + rot * Vector3.forward * (f.length / 2f), rot);
            wheels.Add((wheel.transform, glow, f, new[] { -1 }));
        }

        // ---- drums, barrels, islands -------------------------------------------------------------

        void Drum(Trampoline d)
        {
            var go = Cast("Trommel", true, m =>
            {
                float r = d.half - 0.1f;
                m.Prism(new Vector3(0f, -0.5f, 0f), r, r, 0.68f, 16, Palette.Pusher, Palette.Paper);
                m.Arc(new Vector3(0f, 0.18f, 0f), Quaternion.Euler(90f, 0f, 0f), r, 0.13f, 0f, 360f, 20, Palette.Gold, Palette.GoldDeep, 5);
                m.Prism(new Vector3(0f, 0.18f, 0f), r * 0.55f, r * 0.55f, 0.02f, 14, Palette.Accent, Palette.Accent); m.Prism(new Vector3(0f, 0.2f, 0f), r * 0.32f, r * 0.32f, 0.02f, 12, Palette.Pusher, Palette.Pusher);
            });
            go.transform.SetPositionAndRotation(track.On(d.s, d.lat, 0f), track.Facing(d.s));
            drums.Add((go.transform, new float[1]));
        }

        void Drummed(Vector3 at)
        {
            float best = 99f; int hit = -1;
            for (int i = 0; i < drums.Count; i++) { float d = (drums[i].t.position - at).sqrMagnitude; if (d < best) { best = d; hit = i; } }
            if (hit >= 0) drums[hit].dip[0] = 1f;
        }

        void Rollers(MeshBag bag, Barrel r)
        {
            // A striped channel shows where the barrel runs.
            float w = r.radius + 0.35f, a = Mathf.Min(r.from, r.to) - r.radius, b = Mathf.Max(r.from, r.to) + r.radius; int n = 10; var up = track.At(r.s).up.U();
            for (int i = 0; i < n; i++)
            {
                float x0 = Mathf.Lerp(a, b, i / (float)n), x1 = Mathf.Lerp(a, b, (i + 1f) / n);
                foreach (float s in new[] { -w, w - 0.3f }) bag.Quad(track.On(r.s + s, x0, 0.03f), track.On(r.s + s, x1, 0.03f), track.On(r.s + s + 0.3f, x1, 0.03f), track.On(r.s + s + 0.3f, x0, 0.03f), up, i % 2 == 0 ? Palette.Accent : Palette.Ink);
            }
            var go = Cast("Rollfass", true, m =>
            {
                const int sides = 12; float[] z = { -1.15f, -0.55f, 0f, 0.55f, 1.15f }, q = { 0.84f, 1.02f, 1.1f, 1.02f, 0.84f };
                for (int k = 0; k + 1 < z.Length; k++)
                    for (int i = 0; i < sides; i++)
                    {
                        float u = i * Mathf.PI * 2f / sides, v = (i + 1) * Mathf.PI * 2f / sides; Vector3 P(float t, int j) => new Vector3(Mathf.Cos(t) * q[j], Mathf.Sin(t) * q[j], z[j]);
                        m.Quad(P(u, k), P(v, k), P(v, k + 1), P(u, k + 1), new Vector3(Mathf.Cos((u + v) / 2f), Mathf.Sin((u + v) / 2f), 0f), i % 2 == 0 ? Palette.IslePlank : Palette.IslePlankDeep);
                    }
                foreach (float s in new[] { -0.72f, 0.72f }) m.Arc(new Vector3(0f, 0f, s), Quaternion.identity, 1f, 0.09f, 0f, 360f, 14, Palette.Gold, Palette.GoldDeep, 4);
                foreach (float s in new[] { -1f, 1f }) { m.Prism(new Vector3(0f, 0f, s * 1.08f), 0.84f, 0.84f, 0.04f, 12, Palette.IslePlankDeep, Palette.CanyonCream, Quaternion.Euler(s * 90f, 0f, 0f)); m.Box(new Vector3(0f, 0f, s * 1.15f), new Vector3(0.9f, 0.18f, 0.05f), Palette.Pusher); m.Box(new Vector3(0f, 0f, s * 1.15f), new Vector3(0.18f, 0.9f, 0.05f), Palette.Pusher); }
            }, true);
            rollers.Add((go.transform, r));
        }

        /// <summary>The island that splits the road: hedge with a golden kerb, a sign with two arrows at its nose.</summary>
        void Island(MeshBag bag, Fork f)
        {
            const float h = 0.75f; const int n = 28;
            for (int i = 0; i < n; i++)
            {
                float d0 = f.length * i / n, d1 = f.length * (i + 1) / n, w0 = f.Half(d0), w1 = f.Half(d1), s0 = f.s + d0, s1 = f.s + d1; var o = track.At(s0); Vector3 up = o.up.U(), side = o.right.U();
                foreach (float q in new[] { -1f, 1f })
                {
                    Vector3 P(float s, float w, float y) => track.On(s, f.lat + q * w, y);
                    bag.Quad(P(s0, w0, 0f), P(s0, w0, h), P(s1, w1, h), P(s1, w1, 0f), side * q, i % 2 == 0 ? Palette.Player(0) : Palette.Paper);
                    bag.Quad(P(s0, w0, h), P(s0, w0 * 0.72f, h), P(s1, w1 * 0.72f, h), P(s1, w1, h), up, Palette.Gold); bag.Quad(P(s0, 0f, h + 0.1f), P(s0, w0 * 0.72f, h), P(s1, w1 * 0.72f, h), P(s1, 0f, h + 0.1f), up, Palette.IsleGrass);
                }
                if (i > 5 && i < n - 5 && i % 3 == 0) RaceProps.Crystal(bag, track.On(s0, f.lat, h), 0.75f, i);
            }
            bag.Place(track.On(f.s + 7f, f.lat, h), track.Facing(f.s + 7f));
            bag.Box(new Vector3(0f, 0.7f, 0f), new Vector3(0.2f, 1.5f, 0.2f), Palette.Gold); bag.Box(new Vector3(0f, 2f, 0f), new Vector3(3f, 1.2f, 0.16f), Palette.Ink); bag.Box(new Vector3(0f, 2f, 0.02f), new Vector3(3.2f, 1.4f, 0.12f), Palette.Gold);
            foreach (float q in new[] { -1f, 1f }) { bag.Tri(new Vector3(q * 1.3f, 2f, -0.1f), new Vector3(q * 0.65f, 2.45f, -0.1f), new Vector3(q * 0.65f, 1.55f, -0.1f), Vector3.back, Palette.Accent); bag.Box(new Vector3(q * 0.42f, 2f, -0.1f), new Vector3(0.5f, 0.32f, 0.03f), Palette.Accent); }
            bag.Home();
        }

        // ---- barrel cannon and glider ramp -------------------------------------------------------

        void Gun(MeshBag bag, Stretch x)
        {
            var mold = new MeshBag(); const int sides = 14; const float r = 3f; float[] z = { -2.6f, -0.9f, 1f, 2.8f, 4.4f }, q = { 0.92f, 1.06f, 1.08f, 1f, 0.84f };
            for (int k = 0; k + 1 < z.Length; k++)
                for (int i = 0; i < sides; i++)
                {
                    float u = i * Mathf.PI * 2f / sides, v = (i + 1) * Mathf.PI * 2f / sides; Vector3 P(float t, int j, float w) => new Vector3(Mathf.Cos(t) * q[j] * w, Mathf.Sin(t) * q[j] * w, z[j]); var o = new Vector3(Mathf.Cos((u + v) / 2f), Mathf.Sin((u + v) / 2f), 0f);
                    mold.Quad(P(u, k, r), P(v, k, r), P(v, k + 1, r), P(u, k + 1, r), o, i % 2 == 0 ? Palette.IslePlank : Palette.IslePlankDeep); mold.Quad(P(u, k, r - 0.25f), P(v, k, r - 0.25f), P(v, k + 1, r - 0.25f), P(u, k + 1, r - 0.25f), -o, Palette.KombatPlum);
                }
            foreach (var (at, size) in new[] { (-2.5f, 0.92f), (-0.7f, 1.08f), (1.6f, 1.08f), (4.3f, 0.86f) }) mold.Arc(new Vector3(0f, 0f, at), Quaternion.identity, r * size, 0.2f, 0f, 360f, 18, Palette.Gold, Palette.GoldDeep, 5);
            var gun = mold.Build(world, "Fasskanone", null, true, true);
            var spot = track.At(x.s); var rot = track.Facing(x.s);
            gun.transform.SetPositionAndRotation(track.On(x.s, 0f, 2.1f), rot); guns.Add((gun.transform, x));
            // Cradle and boards that lead everybody into the barrel.
            bag.Place(track.On(x.s, 0f), rot);
            foreach (float s in new[] { -1f, 1f })
            {
                bag.Box(new Vector3(s * 3.4f, 1.1f, 0.5f), new Vector3(0.6f, 2.4f, 2.6f), Palette.Stone2); bag.Box(new Vector3(s * 3.4f, 2.4f, 0.5f), new Vector3(0.8f, 0.4f, 3f), Palette.Gold);
                float dx = spot.half - 3.2f, a = Mathf.Atan2(dx, 9f) * Mathf.Rad2Deg;
                for (int k = 0; k < 5; k++) bag.Box(new Vector3(s * (3.2f + dx * (k + 0.5f) / 5f), 0.75f, -2.4f - 9f * (k + 0.5f) / 5f), new Vector3(0.3f, 1.3f, 2.1f), k % 2 == 0 ? Palette.Accent : Palette.Ink, Quaternion.Euler(0f, -s * a, 0f));
            }
            bag.Home();
        }

        void Start(MeshBag bag, Stretch x)
        {
            // Two poles with wind socks and a striped sail over the ramp.
            var lights = new MeshBag(); RaceProps.Gate(bag, lights, track, x.s - 13f, Palette.Player(1), Palette.Paper, 6.4f); lights.Build(world, "Segeltor", Glow(Palette.Tile, 1.2f), false);
            for (int k = 0; k < 3; k++)
            {
                // Rings of wind in the air show the way.
                float s = x.s + x.length * (0.22f + 0.26f * k); var o = track.At(s); float t = (s - x.s) / x.length, y = 5.5f * Mathf.Sin(Mathf.PI * Mathf.Pow(t, 0.75f)) + 0.6f;
                var ring = new MeshBag(); ring.Arc(track.On(s, 0f, y), Quaternion.LookRotation(o.fwd.U()), 7.6f, 0.16f, 0f, 360f, 26, Color.white, null, 5); ring.Build(world, "Windring", Glow(Palette.Tile, 1.2f), false);
            }
        }

        // ---- movement ----------------------------------------------------------------------------

        void DrawParts(float t, float dt)
        {
            float clock = sim.Clock + (sim.running ? lag : 0f);
            foreach (var (tr, b, at) in chevrons)
            {
                float s = b.s + 0.7f + Mathf.Repeat(at + b.push * clock, b.length - 1.4f);
                tr.SetPositionAndRotation(track.On(s, b.lat, 0.07f), track.Facing(s));
            }
            foreach (var (wheel, plate, f, shown) in wheels)
            {
                float beat = clock / LuckField.Beat + f.phase; int face = Mathf.FloorToInt(beat); float into = beat - face;
                // Turns on during the last quarter of its beat, so the next face announces itself.
                float turn = face + (into > 0.78f && !Fx.Reduced ? Mathf.SmoothStep(0f, 1f, (into - 0.78f) / 0.22f) : 0f);
                wheel.rotation = track.Facing(f.s) * Quaternion.Euler(90f * turn, 0f, 0f);
                if (shown[0] == face) continue;
                shown[0] = face; var c = LuckTint(f.At(clock)); plate.SetColor("_BaseColor", c); plate.SetColor("_EmissionColor", c * 0.55f);
            }
            foreach (var (tr, dip) in drums)
            {
                dip[0] = Mathf.MoveTowards(dip[0], 0f, dt * 2.6f);
                float k = 1f + (Fx.Reduced ? 0f : Mathf.Sin(dip[0] * 14f) * 0.35f * dip[0]); tr.localScale = new Vector3(2f - k, k, 2f - k);
            }
            foreach (var (tr, r) in rollers)
            {
                float lat = r.At(clock); tr.SetPositionAndRotation(track.On(r.s, lat, r.radius - 0.05f), track.Facing(r.s) * Quaternion.Euler(0f, 0f, -lat / r.radius * Mathf.Rad2Deg));
            }
            foreach (var (tr, x) in guns)
            {
                // Lies flat for the drive in, rears up while somebody sits inside.
                float up = 0f; foreach (var k in sim.karts) if (k.cannon > 0f && Mathf.Abs(track.Ahead(k.shot.s, x.s)) < 1f) up = Mathf.Max(up, k.cannon < KartSim.CannonWait ? k.cannon / KartSim.CannonWait : 1f - (k.cannon - KartSim.CannonWait) * 3f);
                tr.rotation = track.Facing(x.s) * Quaternion.Euler(-26f * Mathf.SmoothStep(0f, 1f, up), 0f, 0f);
            }
        }
    }
}

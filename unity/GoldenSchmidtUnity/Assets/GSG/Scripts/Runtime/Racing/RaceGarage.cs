using UnityEngine;

namespace GSG.Racing
{
    /// <summary>Builds the vehicles out of low-poly hulls in palette colours.</summary>
    public static class RaceGarage
    {
        /// <summary>Six-sided cross-section: sill, widest line and deck, mirrored.</summary>
        static Vector3[] Ring(float z, float sill, float wide, float deck, float yLow, float yMid, float yTop) => new[]
        {
            new Vector3(-sill, yLow, z), new Vector3(-wide, yMid, z), new Vector3(-deck, yTop, z),
            new Vector3(deck, yTop, z), new Vector3(wide, yMid, z), new Vector3(sill, yLow, z)
        };

        /// <summary>„Goldpfeil“: open racer with a long nose, gold engine and rear wing.</summary>
        public static RaceVehicle Arrow(Transform parent, Color paint, Color accent, bool ghost = false)
        {
            var v = RaceVehicle.Create(parent, ghost ? "Geisterauto" : "Goldpfeil");
            var bag = new MeshBag();
            Color dark = Color.Lerp(paint, Palette.Ink, 0.45f), gold = Palette.Gold, deep = Palette.GoldDeep;
            // Order of the sides: lower left, upper left, deck, upper right, lower right, floor.
            var skin = new[] { dark, paint, paint, paint, dark, Palette.Ink };
            bag.Loft(new[]
            {
                Ring(2.15f, 0.34f, 0.42f, 0.24f, 0.2f, 0.3f, 0.38f), Ring(1.75f, 0.56f, 0.66f, 0.42f, 0.18f, 0.36f, 0.52f),
                Ring(0.95f, 0.6f, 0.72f, 0.5f, 0.18f, 0.44f, 0.68f), Ring(0.35f, 0.7f, 0.9f, 0.56f, 0.18f, 0.5f, 0.78f),
                Ring(-0.75f, 0.74f, 0.96f, 0.6f, 0.18f, 0.54f, 0.82f), Ring(-1.45f, 0.66f, 0.82f, 0.5f, 0.22f, 0.56f, 0.84f), Ring(-1.95f, 0.5f, 0.6f, 0.4f, 0.34f, 0.58f, 0.76f)
            }, skin);
            // Stripe over nose and engine cover.
            bag.Quad(new Vector3(-0.13f, 0.385f, 2.16f), new Vector3(0.13f, 0.385f, 2.16f), new Vector3(0.13f, 0.53f, 1.75f), new Vector3(-0.13f, 0.53f, 1.75f), Vector3.up, accent);
            bag.Quad(new Vector3(-0.13f, 0.53f, 1.75f), new Vector3(0.13f, 0.53f, 1.75f), new Vector3(0.17f, 0.69f, 0.95f), new Vector3(-0.17f, 0.69f, 0.95f), Vector3.up, accent);
            // Splitter, side blades and diffuser.
            bag.Box(new Vector3(0f, 0.16f, 2.02f), new Vector3(1.7f, 0.06f, 0.5f), Palette.Ink); bag.Box(new Vector3(0f, 0.21f, 2.24f), new Vector3(1.7f, 0.07f, 0.08f), gold);
            foreach (float s in new[] { -1f, 1f })
            {
                bag.Box(new Vector3(s * 0.86f, 0.24f, 2.02f), new Vector3(0.06f, 0.24f, 0.46f), accent);
                bag.Box(new Vector3(s * 0.93f, 0.26f, -0.2f), new Vector3(0.12f, 0.12f, 1.5f), gold);
                // Fenders over the wheels.
                Fender(bag, new Vector3(s * 0.88f, 0.36f, 1.28f), 0.46f, 0.34f, paint, accent);
                Fender(bag, new Vector3(s * 0.92f, 0.4f, -1.22f), 0.52f, 0.42f, paint, accent);
                bag.Box(new Vector3(s * 0.36f, 0.42f, 2.06f), new Vector3(0.22f, 0.07f, 0.06f), Palette.Paper, Quaternion.Euler(0f, s * 24f, 0f));
                bag.Prism(new Vector3(s * 0.3f, 0.5f, -1.8f), 0.1f, 0.13f, 0.42f, 9, gold, Palette.Ink, Quaternion.Euler(-82f, 0f, 0f));
                // Wing posts and end plates.
                bag.Box(new Vector3(s * 0.34f, 0.98f, -1.72f), new Vector3(0.05f, 0.46f, 0.26f), Palette.Ink, Quaternion.Euler(14f, 0f, 0f));
                bag.Box(new Vector3(s * 0.92f, 1.22f, -1.86f), new Vector3(0.05f, 0.34f, 0.56f), paint);
            }
            bag.Box(new Vector3(0f, 1.22f, -1.84f), new Vector3(1.82f, 0.06f, 0.44f), accent, Quaternion.Euler(-9f, 0f, 0f)); bag.Box(new Vector3(0f, 1.3f, -2.02f), new Vector3(1.82f, 0.05f, 0.18f), gold, Quaternion.Euler(-26f, 0f, 0f));
            // Cockpit: dark tub, windscreen, roll bar, engine with gold covers.
            bag.Box(new Vector3(0f, 0.8f, -0.2f), new Vector3(0.86f, 0.05f, 1.05f), Palette.Ink);
            bag.Quad(new Vector3(-0.46f, 0.74f, 0.62f), new Vector3(0.46f, 0.74f, 0.62f), new Vector3(0.36f, 1.02f, 0.3f), new Vector3(-0.36f, 1.02f, 0.3f), new Vector3(0f, 1f, 1f), Palette.Tile);
            bag.Quad(new Vector3(-0.46f, 0.74f, 0.61f), new Vector3(0.46f, 0.74f, 0.61f), new Vector3(0.36f, 1.02f, 0.29f), new Vector3(-0.36f, 1.02f, 0.29f), new Vector3(0f, -1f, -1f), Palette.Tile);
            bag.Box(new Vector3(0f, 0.93f, -0.06f), new Vector3(0.05f, 0.05f, 0.34f), Palette.Ink, Quaternion.Euler(36f, 0f, 0f));
            bag.Arc(new Vector3(0f, 0.82f, -0.78f), Quaternion.identity, 0.44f, 0.05f, 0f, 180f, 10, gold);
            bag.Box(new Vector3(0f, 0.92f, -1.18f), new Vector3(0.62f, 0.22f, 0.6f), deep);
            for (int i = 0; i < 3; i++) foreach (float s in new[] { -1f, 1f }) bag.Prism(new Vector3(s * 0.2f, 1.0f, -1.0f - i * 0.18f), 0.06f, 0.075f, 0.16f, 7, gold, Palette.Ink, Quaternion.Euler(0f, 0f, -s * 24f));
            bag.Build(v.body, "Hülle", null, true, true);
            // The wheel turns by itself and comes closer for the view from the cockpit; golden at the top, so its angle can be read.
            var rim = new MeshBag();
            rim.Arc(Vector3.zero, Quaternion.identity, 0.19f, 0.021f, 108f, 432f, 20, Palette.Ink, null, 6); rim.Arc(Vector3.zero, Quaternion.identity, 0.19f, 0.025f, 72f, 108f, 4, gold, null, 6);
            foreach (float a in new[] { 0f, 180f, 270f }) rim.Box(Quaternion.Euler(0f, 0f, a) * new Vector3(0.1f, 0f, 0f), new Vector3(0.17f, 0.04f, 0.015f), deep, Quaternion.Euler(0f, 0f, a));
            v.steering = rim.Build(v.body, "Lenkrad", null, false).transform;
            var lamps = new MeshBag();
            lamps.Box(new Vector3(0f, 0.64f, -1.97f), new Vector3(0.9f, 0.08f, 0.05f), Color.white);
            lamps.Build(v.body, "Rücklicht", Kit.Toon(Palette.Pusher, 0f, 0f, Palette.Pusher * 1.8f), false);
            v.hips = new Vector3(0f, 0.78f, -0.5f); v.hand = new Vector3(0.15f, 1.04f, -0.2f); v.foot = new Vector3(0.14f, 0.62f, 0.2f);
            v.AddWheels(0.88f, 1.28f, -1.22f, 0.36f, 0.32f, gold);
            foreach (float s in new[] { -0.3f, 0.3f }) { var p = new GameObject("Auspuff").transform; p.SetParent(v.body, false); p.localPosition = new Vector3(s, 0.54f, -2.25f); v.pipes.Add(p); }
            return v;
        }

        static void Fender(MeshBag bag, Vector3 hub, float radius, float width, Color paint, Color accent)
        {
            const int n = 5;
            for (int i = 0; i < n; i++)
            {
                float a = Mathf.Lerp(12f, 168f, i / (float)n) * Mathf.Deg2Rad, b = Mathf.Lerp(12f, 168f, (i + 1) / (float)n) * Mathf.Deg2Rad;
                Vector3 P(float w, float r, float x) => hub + new Vector3(x, Mathf.Sin(w) * r, Mathf.Cos(w) * r);
                float h = width / 2f, r1 = radius + 0.07f;
                var up = P((a + b) / 2f, 1f, 0f) - hub;
                bag.Quad(P(a, r1, -h), P(a, r1, h), P(b, r1, h), P(b, r1, -h), up, i == 2 ? accent : paint);
                bag.Quad(P(a, radius, -h), P(a, radius, h), P(b, radius, h), P(b, radius, -h), -up, Palette.Ink);
                foreach (float x in new[] { -h, h }) bag.Quad(P(a, radius, x), P(a, r1, x), P(b, r1, x), P(b, radius, x), Vector3.right * x, paint);
            }
        }

        /// <summary>Forge kart: short, wide and round, in the colour of its driver.</summary>
        public static RaceVehicle Kart(Transform parent, Color paint)
        {
            var v = RaceVehicle.Create(parent, "Kart");
            var bag = new MeshBag();
            Color dark = Color.Lerp(paint, Palette.Ink, 0.4f), light = Color.Lerp(paint, Palette.Paper, 0.45f), gold = Palette.Gold;
            var skin = new[] { dark, paint, light, paint, dark, Palette.Ink };
            // Nose, tub and tail.
            bag.Loft(new[]
            {
                Ring(1.12f, 0.2f, 0.28f, 0.14f, 0.16f, 0.27f, 0.34f), Ring(0.92f, 0.34f, 0.44f, 0.26f, 0.14f, 0.32f, 0.48f), Ring(0.45f, 0.38f, 0.5f, 0.32f, 0.14f, 0.34f, 0.56f), Ring(0.3f, 0.38f, 0.5f, 0.32f, 0.14f, 0.34f, 0.5f)
            }, skin);
            bag.Box(new Vector3(0f, 0.17f, -0.2f), new Vector3(0.96f, 0.1f, 1.3f), Palette.Ink);
            foreach (float s in new[] { -1f, 1f })
            {
                bag.Loft(new[] { Ring(0.42f, 0.1f, 0.12f, 0.06f, 0.14f, 0.24f, 0.32f), Ring(0.2f, 0.16f, 0.2f, 0.12f, 0.12f, 0.28f, 0.44f), Ring(-0.42f, 0.16f, 0.2f, 0.12f, 0.12f, 0.28f, 0.44f), Ring(-0.6f, 0.1f, 0.12f, 0.06f, 0.14f, 0.24f, 0.32f) }.Shift(new Vector3(s * 0.56f, 0f, 0f)), skin);
                bag.Prism(new Vector3(s * 0.22f, 0.42f, -0.98f), 0.06f, 0.1f, 0.3f, 8, gold, Palette.Ink, Quaternion.Euler(-62f, 0f, 0f));
                bag.Box(new Vector3(s * 0.28f, 0.4f, 1.0f), new Vector3(0.12f, 0.1f, 0.06f), Palette.Accent, Quaternion.Euler(-20f, s * 26f, 0f));
            }
            // Bumpers: gold tubes in front and behind.
            bag.Arc(new Vector3(0f, 0.2f, 0.72f), Quaternion.Euler(90f, 0f, 0f), 0.56f, 0.05f, 25f, 155f, 8, gold);
            bag.Arc(new Vector3(0f, 0.28f, -0.62f), Quaternion.Euler(90f, 0f, 0f), 0.62f, 0.05f, 205f, 335f, 8, gold);
            // Seat, engine, wheel and the anvil crest on the nose.
            bag.Box(new Vector3(0f, 0.3f, -0.28f), new Vector3(0.56f, 0.16f, 0.5f), dark); bag.Box(new Vector3(0f, 0.5f, -0.54f), new Vector3(0.6f, 0.36f, 0.1f), dark, Quaternion.Euler(-10f, 0f, 0f)); bag.Box(new Vector3(0f, 0.68f, -0.57f), new Vector3(0.64f, 0.06f, 0.13f), gold, Quaternion.Euler(-10f, 0f, 0f));
            bag.Box(new Vector3(0f, 0.38f, -0.8f), new Vector3(0.5f, 0.3f, 0.32f), Palette.Stone2); bag.Prism(new Vector3(0f, 0.52f, -0.8f), 0.15f, 0.13f, 0.12f, 8, gold);
            bag.Arc(new Vector3(0f, 0.82f, 0.05f), Quaternion.Euler(32f, 0f, 0f), 0.17f, 0.03f, 0f, 360f, 12, Palette.Ink); bag.Box(new Vector3(0f, 0.67f, 0.2f), new Vector3(0.06f, 0.06f, 0.46f), Palette.Ink, Quaternion.Euler(46f, 0f, 0f)); bag.Box(new Vector3(0f, 0.82f, 0.05f), new Vector3(0.3f, 0.05f, 0.03f), gold, Quaternion.Euler(32f, 0f, 0f));
            bag.Box(new Vector3(0f, 0.5f, 0.78f), new Vector3(0.24f, 0.02f, 0.1f), gold, Quaternion.Euler(8f, 0f, 0f)); bag.Box(new Vector3(0f, 0.5f, 0.68f), new Vector3(0.1f, 0.02f, 0.12f), gold, Quaternion.Euler(8f, 0f, 0f));
            bag.Build(v.body, "Hülle", null, true, true);
            v.hips = new Vector3(0f, 0.44f, -0.3f); v.hand = new Vector3(0.16f, 0.84f, 0.03f); v.foot = new Vector3(0.15f, 0.24f, 0.3f);
            v.AddWheels(0.62f, 0.68f, -0.66f, 0.24f, 0.24f, light, 1.18f);
            foreach (float s in new[] { -0.22f, 0.22f }) { var p = new GameObject("Auspuff").transform; p.SetParent(v.body, false); p.localPosition = new Vector3(s, 0.56f, -1.26f); v.pipes.Add(p); }
            return v;
        }

        static Vector3[][] Shift(this Vector3[][] rings, Vector3 by)
        {
            foreach (var ring in rings) for (int i = 0; i < ring.Length; i++) ring[i] += by;
            return rings;
        }
    }
}

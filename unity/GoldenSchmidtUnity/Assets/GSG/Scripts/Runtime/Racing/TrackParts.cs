using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// The visible side of the parts both games share: sign gates where something begins or ends and markings on
    /// the road for as long as it lasts. Everything comes from the stretches of the track.
    /// </summary>
    public static class TrackParts
    {
        static Material Glow(Color c, float strength, string name) => new(Kit.Toon(c, 0f, 0f, c * strength)) { name = name };

        public static void Build(RaceTrack track, Transform world)
        {
            var bag = new MeshBag(120f);
            foreach (var x in track.stretches)
            {
                switch (x.part)
                {
                    case Part.EngineOff:
                        Sign(bag, world, track, x.s, Palette.PartEngine, Power); Sign(bag, world, track, x.End, Palette.TileSafe, Power);
                        // Dead cables along the edges as long as the engine is off.
                        Dashes(world, track, x, Palette.PartEngine, 9f, 2.2f); break;
                    case Part.Cockpit: Sign(bag, world, track, x.s, Palette.PartCockpit, Eye); break;
                    case Part.SlowMotion: Sign(bag, world, track, x.s - 26f, Palette.PartSlow, Glass); break;
                    case Part.Magnet: Magnet(bag, world, track, x); break;
                    case Part.Loop: case Part.Roll: Rings(world, track, x); break;
                }
            }
            bag.Build(world, "Schilder");
        }

        // ---- signs -------------------------------------------------------------------------------

        static void Power(MeshBag b) { b.Arc(Vector3.zero, Quaternion.identity, 0.62f, 0.12f, 120f, 420f, 14, Color.white); b.Box(new Vector3(0f, 0.5f, 0f), new Vector3(0.24f, 0.8f, 0.2f), Color.white); }
        static void Eye(MeshBag b)
        {
            b.Arc(new Vector3(0f, -0.62f, 0f), Quaternion.identity, 1.1f, 0.1f, 35f, 145f, 10, Color.white); b.Arc(new Vector3(0f, 0.62f, 0f), Quaternion.identity, 1.1f, 0.1f, 215f, 325f, 10, Color.white);
            b.Prism(new Vector3(0f, 0f, -0.1f), 0.32f, 0.32f, 0.2f, 10, Color.white, null, Quaternion.Euler(90f, 0f, 0f));
        }
        static void Glass(MeshBag b)
        {
            foreach (float s in new[] { -1f, 1f })
            {
                b.Box(new Vector3(0f, s * 0.8f, 0f), new Vector3(1.3f, 0.18f, 0.22f), Color.white);
                b.Tri(new Vector3(-0.52f, s * 0.68f, -0.02f), new Vector3(0.52f, s * 0.68f, -0.02f), new Vector3(0f, 0f, -0.02f), Vector3.back, Color.white);
                b.Tri(new Vector3(-0.52f, s * 0.68f, 0.02f), new Vector3(0.52f, s * 0.68f, 0.02f), new Vector3(0f, 0f, 0.02f), Vector3.forward, Color.white);
            }
        }

        /// <summary>An arch with a glowing frame and a symbol in the middle, readable long before it is reached.</summary>
        static void Sign(MeshBag bag, Transform world, RaceTrack track, float s, Color color, System.Action<MeshBag> icon)
        {
            var spot = track.At(s); var pos = spot.pos.U(); var rot = Quaternion.LookRotation(spot.fwd.U(), spot.up.U()); float w = spot.half + Mathf.Max(spot.shoulderL, spot.shoulderR) + 0.9f; const float h = 6.6f;
            var light = new MeshBag(); bag.Place(pos, rot); light.Place(pos, rot);
            foreach (float x in new[] { -w, w }) { bag.Box(new Vector3(x, h * 0.5f - 0.4f, 0f), new Vector3(0.7f, h + 0.9f, 0.9f), Palette.Stone2); light.Box(new Vector3(x * 0.955f, h * 0.5f, -0.1f), new Vector3(0.16f, h * 0.92f, 0.5f), Color.white); }
            bag.Box(new Vector3(0f, h + 0.1f, 0f), new Vector3(w * 2f + 0.7f, 0.6f, 0.9f), Palette.Stone2); light.Box(new Vector3(0f, h - 0.3f, -0.1f), new Vector3(w * 1.86f, 0.16f, 0.5f), Color.white);
            bag.Box(new Vector3(0f, h + 0.3f, 0f), new Vector3(4.4f, 2.7f, 0.5f), Palette.Ink); bag.Box(new Vector3(0f, h + 0.3f, 0.02f), new Vector3(4.8f, 3.1f, 0.3f), Palette.Gold);
            light.Place(pos + rot * new Vector3(0f, h + 0.3f, -0.34f), rot, 1.15f); icon(light);
            bag.Home(); light.Home();
            light.Build(world, "Schildlicht", Glow(color, 1.6f, "Schild"), false);
        }

        /// <summary>Glowing dashes along both edges of the road.</summary>
        static void Dashes(Transform world, RaceTrack track, Stretch x, Color color, float every, float length)
        {
            var bag = new MeshBag(140f);
            for (float s = x.s + 2f; s + length < x.End; s += every)
                foreach (float side in new[] { -1f, 1f })
                {
                    float lat = side * (track.At(s).half - 1.15f);
                    bag.Quad(track.On(s, lat - 0.18f, 0.04f), track.On(s, lat + 0.18f, 0.04f), track.On(s + length, lat + 0.18f, 0.04f), track.On(s + length, lat - 0.18f, 0.04f), track.At(s).up.U(), Color.white);
                }
            bag.Build(world, "Randlicht", Glow(color, 1.1f, "Randlicht"), false);
        }

        /// <summary>Coils beside the road and glowing cross bars: here the road pulls.</summary>
        static void Magnet(MeshBag bag, Transform world, RaceTrack track, Stretch x)
        {
            var light = new MeshBag(140f);
            for (float s = x.s; s + 1f <= x.End; s += 1f)
            {
                var a = track.At(s); var b = track.At(s + 1f);
                foreach (float side in new[] { -1f, 1f })
                {
                    Vector3 P(Spot o, float lat, float h) => o.pos.U() + o.right.U() * (side * (o.half - lat)) + o.up.U() * h;
                    light.Quad(P(a, 0.95f, 0.05f), P(a, 0.6f, 0.05f), P(b, 0.6f, 0.05f), P(b, 0.95f, 0.05f), a.up.U(), Color.white);
                }
                if ((int)(s - x.s) % 6 != 0) continue;
                var c = track.At(s + 0.4f); Vector3 Q(Spot o, float lat) => o.pos.U() + o.right.U() * lat + o.up.U() * 0.04f; float w = a.half - 1.1f;
                light.Quad(Q(a, -w), Q(a, w), Q(c, w), Q(c, -w), a.up.U(), Color.white);
                if ((int)(s - x.s) % 12 != 0) continue;
                var rot = Quaternion.LookRotation(a.fwd.U(), a.up.U());
                foreach (float side in new[] { -1f, 1f })
                {
                    // Horseshoe magnets on the barriers.
                    bag.Place(a.pos.U() + a.right.U() * (side * (a.half + 0.75f)) + a.up.U() * 1.7f, rot * Quaternion.Euler(0f, 90f, 0f));
                    bag.Arc(Vector3.zero, Quaternion.identity, 0.62f, 0.2f, 0f, 180f, 8, Palette.Pusher); foreach (float q in new[] { -0.62f, 0.62f }) { bag.Box(new Vector3(q, -0.25f, 0f), new Vector3(0.4f, 0.5f, 0.4f), Palette.Pusher); bag.Box(new Vector3(q, -0.65f, 0f), new Vector3(0.4f, 0.34f, 0.4f), Palette.Paper); }
                    bag.Home();
                }
            }
            light.Build(world, "Magnetlicht", Glow(Palette.PartMagnet, 1.5f, "Magnetbahn"), false);
        }

        /// <summary>Light rings around loops and rolls, so the way through is readable at full speed.</summary>
        static void Rings(Transform world, RaceTrack track, Stretch x)
        {
            var light = new MeshBag(140f); int n = Mathf.Max(3, Mathf.RoundToInt(x.length / 16f));
            for (int i = 0; i < n; i++)
            {
                var o = track.At(x.s + (i + 0.5f) * x.length / n); var rot = Quaternion.LookRotation(o.fwd.U(), o.up.U());
                light.Arc(o.pos.U() + o.up.U() * 0.2f, rot, o.half + 0.9f, 0.13f, 6f, 174f, 14, Color.white, null, 4);
            }
            light.Build(world, "Lichtringe", Glow(x.part == Part.Loop ? Palette.Accent : Palette.Rune, 1.4f, "Lichtringe"), false);
        }
    }
}

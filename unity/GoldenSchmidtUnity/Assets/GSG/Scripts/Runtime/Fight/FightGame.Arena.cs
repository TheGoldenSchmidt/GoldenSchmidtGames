using UnityEngine;
using static GSG.Kit;

namespace GSG.Fight
{
    /// <summary>
    /// The arena "Schulterinsel": a floating grass island with cliff faces exactly where the rules
    /// put the main stage (x −7.5…7.5, top 0, bottom −3), two plank platforms and a stone slab on
    /// top, the sea far below the blast line, palms, distant islands, a lighthouse and clouds.
    /// Also the weapon models shared by items on the ground, held weapons and thrown ones.
    /// </summary>
    public partial class FightGame
    {
        Transform world;

        void BuildArena()
        {
            world = new GameObject("Schulterinsel").transform;
            float x0 = (float)FightSim.StageX0, x1 = (float)FightSim.StageX1, w = x1 - x0, bottom = (float)FightSim.StageBottom;
            // Main stage: grass top, sandy rim, cliff body down to the rules' bottom, a rocky root below (behind the fighters).
            Box(world, Palette.IsleGrass, new Vector3(0f, -0.17f, 0.4f), new Vector3(w + 0.1f, 0.36f, 3.2f), 1.1f).name = "Wiese";
            Box(world, Palette.IsleGrassDeep, new Vector3(0f, -0.4f, 0.4f), new Vector3(w + 0.3f, 0.16f, 3.3f), 1f);
            Box(world, Palette.IsleCliff, new Vector3(0f, (bottom - 0.45f) / 2f, 0.45f), new Vector3(w, -bottom - 0.45f, 3.1f), 1.3f).name = "Fels";
            for (int i = 0; i < 9; i++)
            {
                // Rock strata and boulders on the cliff face.
                float x = x0 + 0.9f + i * 1.65f, y = -0.9f - (i % 3) * 0.55f;
                Prim(PrimitiveType.Sphere, world, i % 2 == 0 ? Palette.IsleCliffDeep : Palette.IsleCliff, new Vector3(x, y, -1.05f), new Vector3(1.1f, 0.5f, 0.4f), 1.2f);
            }
            Box(world, Palette.IsleCliffDeep, new Vector3(0f, bottom + 0.15f, 0.45f), new Vector3(w - 0.2f, 0.3f, 3f), 1f);
            var root = Toon(Palette.IsleCliffDeep, 1.3f);
            var cone = Cone(7);
            foreach (var (x, s) in new[] { (-4.6f, 2.6f), (-1.2f, 3.6f), (2.2f, 3f), (5.2f, 2f) })
            {
                var tip = Part(world, "Felszacke", cone, root, new Vector3(x, bottom, 1.6f), new Vector3(s * 0.55f, s, s * 0.55f));
                tip.transform.localRotation = Quaternion.Euler(180f, 0f, 0f);
            }
            // Sand rims at both ledges (where the hands grab).
            foreach (var x in new[] { x0 + 0.15f, x1 - 0.15f }) Box(world, Palette.IsleSand, new Vector3(x, -0.12f, -0.8f), new Vector3(0.35f, 0.28f, 0.5f), 1f);
            // Grass tufts and flowers along the front edge.
            for (int i = 0; i < 18; i++)
            {
                float x = x0 + 0.5f + i * (w - 1f) / 17f;
                Part(world, "Halm", cone, Toon(i % 3 == 0 ? Palette.IsleGrassDeep : Palette.IsleGrass, 0.6f), new Vector3(x, 0f, -1.05f + (i % 2) * 0.15f), new Vector3(0.18f, 0.32f + (i % 3) * 0.08f, 0.18f), false);
                if (i % 4 == 1) Prim(PrimitiveType.Sphere, world, i % 8 == 1 ? Palette.Door : Palette.Accent, new Vector3(x + 0.25f, 0.12f, -1.1f), Vector3.one * 0.14f, 0.5f);
            }
            // Palms behind the fighters, leaning out over the edges; crowns clear of the plank platforms.
            foreach (var (x, h, lean) in new[] { (-6.9f, 4.5f, 12f), (6.8f, 4.1f, -10f) }) Palm(new Vector3(x, 0f, 1.8f), h, lean);
            // Thin platforms: planks on a floating rock, the top one a stone slab with a rune band.
            for (int i = 0; i < FightSim.Platforms.Length; i++)
            {
                var (px0, px1, py) = FightSim.Platforms[i];
                float cx = (float)(px0 + px1) / 2f, pw = (float)(px1 - px0), y = (float)py;
                bool top = i == 2;
                var plank = Box(world, top ? Palette.Stone : Palette.IslePlank, new Vector3(cx, y - 0.13f, 0.2f), new Vector3(pw, 0.26f, 1.6f), 1.2f);
                plank.name = top ? "Steinplatte" : "Planken";
                if (top) Box(world, Palette.Rune, new Vector3(cx, y - 0.2f, -0.61f), new Vector3(pw - 0.6f, 0.06f, 0.02f), 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.Rune, 0f, 0f, Palette.Rune * 1.4f);
                else for (float x = (float)px0 + 0.45f; x < px1; x += 0.9f) Box(world, Palette.IslePlankDeep, new Vector3(x, y - 0.13f, -0.61f), new Vector3(0.05f, 0.27f, 0.02f), 0f);
                var rock = Part(world, "Schwebefels", cone, Toon(top ? Palette.StoneShadow : Palette.IsleCliff, 1.2f), new Vector3(cx, y - 0.26f, 0.4f), new Vector3(pw * 0.32f, 1.1f, 0.7f));
                rock.transform.localRotation = Quaternion.Euler(180f, 0f, 0f);
                if (!top) Part(world, "Moos", cone, Toon(Palette.IsleGrass, 0.8f), new Vector3(cx, y - 0.02f, 0.85f), new Vector3(pw * 0.48f, 0.18f, 0.45f), false);
            }
            // Sea far below (under the blast line), distant islands and a lighthouse, clouds.
            // Keep the near edge in front of the camera at every zoom. With the old edge at
            // z = -30, clipping the huge triangles could put water over the fighters mid-zoom.
            const float seaNear = -12f, seaFar = 110f;
            var sea = Box(world, Palette.IsleSea, new Vector3(0f, (float)FightSim.BlastBottom - 2.5f, (seaNear + seaFar) / 2f),
                new Vector3(400f, 0.2f, seaFar - seaNear), 0f);
            sea.name = "Meer";
            sea.GetComponent<Renderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            foreach (var (x, z, s) in new[] { (-34f, 70f, 9f), (30f, 85f, 12f), (60f, 60f, 6f), (-70f, 95f, 14f) })
            {
                var isle = Part(world, "Ferninsel", Lathe(new[] { new Vector2(0f, 0f), new Vector2(1f, 0f), new Vector2(0.75f, 0.35f), new Vector2(0.3f, 0.6f), new Vector2(0f, 0.65f) }, 12), Toon(Palette.IsleGrassDeep, 0.6f), new Vector3(x, (float)FightSim.BlastBottom - 2.4f, z), new Vector3(s, s, s), false);
                isle.name = "Ferninsel";
            }
            Lighthouse(new Vector3(36f, (float)FightSim.BlastBottom - 2.4f, 84f));
            var cloud = Toon(Palette.Paper, 0f, 0.35f);
            foreach (var (x, y, z, s) in new[] { (-22f, 9f, 30f, 3f), (18f, 12f, 36f, 4f), (-8f, 16f, 46f, 5f), (30f, 3f, 50f, 4f), (-36f, 2f, 54f, 5f), (6f, -4f, 26f, 3f) })
                for (int k = 0; k < 3; k++)
                {
                    var c = Prim(PrimitiveType.Sphere, world, Palette.Paper, new Vector3(x + (k - 1) * s * 0.7f, y + (k == 1 ? s * 0.25f : 0f), z), new Vector3(s * 1.2f, s * 0.7f, s * 0.8f), 0f);
                    c.GetComponent<Renderer>().sharedMaterial = cloud;
                    c.GetComponent<Renderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                    c.name = "Wolke";
                }
            if (!Fx.Reduced)
            {
                var glitter = Fx.Looping("Meeresglitzern", world, new Vector3(120f, 0.1f, 60f), Palette.Paper, 30f, 1.2f, 0f, 0.25f, true, Vector3.up);
                glitter.transform.localPosition = new Vector3(0f, (float)FightSim.BlastBottom - 2.3f, 50f);
            }
            StaticBatchingUtility.Combine(world.gameObject);
        }

        void Palm(Vector3 at, float height, float lean)
        {
            var palm = new GameObject("Palme").transform;
            palm.SetParent(world, false);
            palm.localPosition = at;
            palm.localRotation = Quaternion.Euler(0f, 0f, lean);
            var trunk = Toon(Palette.IslePlank, 1.1f);
            for (int i = 0; i < 5; i++)
            {
                float k = i / 5f;
                var seg = Cyl(palm, Palette.IslePlank, new Vector3(0f, height * (k + 0.1f), 0f), 0.2f - k * 0.05f, height / 5f + 0.05f, 1.1f);
                seg.GetComponent<Renderer>().sharedMaterial = trunk;
            }
            var leaf = Toon(Palette.IslePalm, 1f);
            for (int i = 0; i < 6; i++)
            {
                var l = Box(palm, Palette.IslePalm, new Vector3(0f, height + 0.15f, 0f), new Vector3(0.35f, 0.06f, 1.8f), 1f);
                l.GetComponent<Renderer>().sharedMaterial = leaf;
                l.transform.localRotation = Quaternion.Euler(18f, i * 60f, 0f);
                l.transform.localPosition += l.transform.localRotation * new Vector3(0f, 0f, 0.8f);
            }
            for (int i = 0; i < 3; i++) Prim(PrimitiveType.Sphere, palm, Palette.IslePlankDeep, new Vector3(Mathf.Cos(i * 2.1f) * 0.2f, height - 0.1f, Mathf.Sin(i * 2.1f) * 0.2f), Vector3.one * 0.24f, 0.8f);
        }

        void Lighthouse(Vector3 at)
        {
            var t = new GameObject("Leuchtturm").transform;
            t.SetParent(world, false);
            t.localPosition = at;
            for (int i = 0; i < 4; i++) Cyl(t, i % 2 == 0 ? Palette.Paper : Palette.Pusher, new Vector3(0f, 1.5f + i * 3f, 0f), 1.4f - i * 0.15f, 3f, 0.8f);
            Cyl(t, Palette.Accent, new Vector3(0f, 13.6f, 0f), 0.9f, 1.2f, 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.Accent, 0f, 0f, Palette.Accent * 1.5f);
            Part(t, "Dach", Cone(8), Toon(Palette.Pusher, 0.8f), new Vector3(0f, 14.2f, 0f), new Vector3(1.2f, 1.4f, 1.2f), false);
        }

        // ---- weapons ----------------------------------------------------------------------------

        /// <summary>Colour of an item's halo and icon.</summary>
        static Color ItemColor(string kind) => kind switch
        {
            "sword" => Palette.IsleSteel, "blaster" => Palette.Seesaw, "wand" => Palette.Hold, "bomb" => Palette.Warn, "potion" => Palette.Goo, _ => Palette.Paper
        };

        /// <summary>A weapon model, about 0.8 m long along +y (handle at the origin).</summary>
        static Transform MakeItem(string kind, Transform parent)
        {
            var root = new GameObject(FightSim.ItemNames.TryGetValue(kind, out var n) ? n : kind).transform;
            root.SetParent(parent, false);
            switch (kind)
            {
                case "sword":
                    Cyl(root, Palette.IslePlankDeep, new Vector3(0f, 0.08f, 0f), 0.045f, 0.18f, 0.6f);
                    Prim(PrimitiveType.Sphere, root, Palette.Gold, new Vector3(0f, -0.03f, 0f), Vector3.one * 0.08f, 0.6f);
                    Box(root, Palette.Gold, new Vector3(0f, 0.18f, 0f), new Vector3(0.26f, 0.05f, 0.07f), 0.6f);
                    Box(root, Palette.IsleSteel, new Vector3(0f, 0.55f, 0f), new Vector3(0.09f, 0.7f, 0.025f), 0.8f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.IsleSteel, 0.8f, 0.5f);
                    Part(root, "Spitze", Cone(4), Toon(Palette.IsleSteel, 0.8f, 0.5f), new Vector3(0f, 0.9f, 0f), new Vector3(0.064f, 0.1f, 0.018f));
                    break;
                case "blaster":
                    Box(root, Palette.Ink, new Vector3(0f, 0.06f, 0f), new Vector3(0.08f, 0.16f, 0.1f), 0.6f);
                    Box(root, Palette.Wall, new Vector3(0f, 0.17f, 0.1f), new Vector3(0.12f, 0.12f, 0.34f), 0.8f);
                    var barrel = Cyl(root, Palette.Ink, new Vector3(0f, 0.19f, 0.32f), 0.04f, 0.16f, 0.6f);
                    barrel.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                    Prim(PrimitiveType.Sphere, root, Palette.Seesaw, new Vector3(0f, 0.19f, 0.41f), Vector3.one * 0.07f, 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.Seesaw, 0f, 0f, Palette.Seesaw * 1.6f);
                    Box(root, Palette.Seesaw, new Vector3(0f, 0.24f, 0.08f), new Vector3(0.04f, 0.03f, 0.2f), 0f);
                    break;
                case "wand":
                    Cyl(root, Palette.Door, new Vector3(0f, 0.3f, 0f), 0.03f, 0.6f, 0.6f);
                    var star = Part(root, "Stern", Ico(), Toon(Palette.Accent, 0f, 0f, Palette.Accent * 1.7f), new Vector3(0f, 0.66f, 0f), Vector3.one * 0.16f, false);
                    star.transform.localRotation = Quaternion.Euler(20f, 30f, 10f);
                    break;
                case "bomb":
                    Prim(PrimitiveType.Sphere, root, Palette.Ink, new Vector3(0f, 0.2f, 0f), Vector3.one * 0.4f, 1f);
                    Prim(PrimitiveType.Sphere, root, Palette.Paper, new Vector3(-0.08f, 0.3f, -0.12f), Vector3.one * 0.08f, 0f);
                    Cyl(root, Palette.IslePlankDeep, new Vector3(0f, 0.45f, 0f), 0.025f, 0.12f, 0f);
                    Prim(PrimitiveType.Sphere, root, Palette.Warn, new Vector3(0f, 0.53f, 0f), Vector3.one * 0.08f, 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.Warn, 0f, 0f, Palette.Warn * 2f);
                    break;
                case "potion":
                    Prim(PrimitiveType.Sphere, root, Palette.Goo, new Vector3(0f, 0.17f, 0f), Vector3.one * 0.32f, 0.8f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.Goo, 0.8f, 0.4f, Palette.Goo * 0.4f);
                    Cyl(root, Palette.Paper, new Vector3(0f, 0.38f, 0f), 0.06f, 0.14f, 0.6f);
                    Cyl(root, Palette.IslePlank, new Vector3(0f, 0.47f, 0f), 0.07f, 0.06f, 0.6f);
                    break;
            }
            return root;
        }
    }
}

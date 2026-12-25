using System.Collections.Generic;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The arena "Goldschmiede": a stone floor exactly where the rules put the fight (walls at
    /// x −7…7, the floor at y 0), a dark wall with three glowing forge mouths, a channel of molten
    /// gold, anvils, braziers, chains and the banners of the factions.
    /// </summary>
    public partial class KombatGame
    {
        Transform world;
        static readonly Color Shadow = Palette.KombatShadowDeep, ShadowDeep = Palette.KombatVoid;

        void BuildArena()
        {
            world = new GameObject("Goldschmiede").transform;
            var stone = Toon(Palette.StoneShadow, 1.2f);
            var dark = Toon(Palette.TempleNight, 1.1f);
            var gold = Toon(Palette.Gold, 0.8f, 0.45f, Palette.GoldDeep * 0.25f);
            var molten = Toon(Palette.GoldDeep, 0f, 0f, Palette.GoldDeep * 2.2f);
            var ember = Toon(Palette.Hot, 0f, 0f, Palette.LavaGlow * 2.4f);

            // Floor: flagstones in two tones, a gold trim on the front edge, the fight's walls as pillars.
            Box(world, Palette.StoneShadow, new Vector3(0f, -0.5f, 1.6f), new Vector3(30f, 1f, 7.2f), 1.2f).name = "Boden";
            for (int i = -7; i <= 7; i++)
            {
                var slab = Box(world, (i & 1) == 0 ? Palette.StoneShadow : Palette.IsleCliffDeep, new Vector3(i * 1.6f, -0.015f, -0.9f), new Vector3(1.56f, 0.04f, 2.1f), 1f);
                slab.GetComponent<Renderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            }
            Box(world, Palette.Gold, new Vector3(0f, -0.08f, -2.02f), new Vector3(30f, 0.12f, 0.06f), 0f).GetComponent<Renderer>().sharedMaterial = gold;
            foreach (var x in new[] { -7.85f, 7.85f })
            {
                Cyl(world, Palette.StoneShadow, new Vector3(x, 2.6f, 0.9f), 0.42f, 5.2f, 1.2f).GetComponent<Renderer>().sharedMaterial = stone;
                Cyl(world, Palette.Gold, new Vector3(x, 5.3f, 0.9f), 0.55f, 0.3f, 0.8f).GetComponent<Renderer>().sharedMaterial = gold;
                Cyl(world, Palette.Gold, new Vector3(x, 0.12f, 0.9f), 0.55f, 0.24f, 0.8f).GetComponent<Renderer>().sharedMaterial = gold;
            }

            // Back wall with three forge mouths glowing from inside.
            Box(world, Palette.TempleNight, new Vector3(0f, 5f, 5.2f), new Vector3(34f, 12f, 1f), 1.1f).GetComponent<Renderer>().sharedMaterial = dark;
            foreach (var x in new[] { -6.5f, 0f, 6.5f })
            {
                Box(world, Palette.Crust, new Vector3(x, 1.2f, 4.62f), new Vector3(2.4f, 2.4f, 0.2f), 0f);
                Box(world, Palette.Hot, new Vector3(x, 0.45f, 4.5f), new Vector3(2.1f, 0.5f, 0.12f), 0f).GetComponent<Renderer>().sharedMaterial = ember;
                // Arch over the mouth: stone blocks on a half circle.
                for (int k = 0; k <= 8; k++)
                {
                    float a = k * Mathf.PI / 8f;
                    var block = Box(world, Palette.StoneShadow, new Vector3(x + Mathf.Cos(a) * 1.3f, 2.4f + Mathf.Sin(a) * 1.3f, 4.5f), new Vector3(0.5f, 0.36f, 0.44f), 1.2f);
                    block.GetComponent<Renderer>().sharedMaterial = k == 4 ? gold : stone;
                    block.transform.localRotation = Quaternion.Euler(0f, 0f, a * Mathf.Rad2Deg + 90f);
                }
                Box(world, Palette.StoneShadow, new Vector3(x - 1.3f, 1.2f, 4.5f), new Vector3(0.44f, 2.4f, 0.44f), 1.2f).GetComponent<Renderer>().sharedMaterial = stone;
                Box(world, Palette.StoneShadow, new Vector3(x + 1.3f, 1.2f, 4.5f), new Vector3(0.44f, 2.4f, 0.44f), 1.2f).GetComponent<Renderer>().sharedMaterial = stone;
            }
            // The wall's lower half below the arches stays clear of the mouths: stone between them.
            foreach (var x in new[] { -3.25f, 3.25f, -10.5f, 10.5f })
                Box(world, Palette.StoneShadow, new Vector3(x, 1.8f, 4.62f), new Vector3(x < -9f || x > 9f ? 5f : 4f, 3.6f, 0.2f), 1.2f).GetComponent<Renderer>().sharedMaterial = stone;

            // Molten gold in a channel behind the fighters.
            Box(world, Palette.Ink, new Vector3(0f, -0.02f, 3.3f), new Vector3(30f, 0.06f, 0.9f), 0f);
            Box(world, Palette.GoldDeep, new Vector3(0f, 0.01f, 3.3f), new Vector3(30f, 0.04f, 0.6f), 0f).GetComponent<Renderer>().sharedMaterial = molten;

            // Anvils and a quench barrel.
            Anvil(new Vector3(-3.6f, 0f, 2.3f), 1f);
            Anvil(new Vector3(4.3f, 0f, 2.6f), -1f);
            Cyl(world, Palette.IslePlankDeep, new Vector3(-9.6f, 0.5f, 2.2f), 0.5f, 1f, 1.1f);
            Cyl(world, Palette.Night, new Vector3(-9.6f, 1.01f, 2.2f), 0.44f, 0.02f, 0f);

            // Braziers in the front corners.
            foreach (var x in new[] { -10.2f, 10.2f })
            {
                Cyl(world, Palette.Ink, new Vector3(x, 0.6f, -0.8f), 0.08f, 1.2f, 0.8f);
                var bowl = Part(world, "Feuerschale", Lathe(new[] { new Vector2(0f, 0f), new Vector2(0.25f, 0f), new Vector2(0.55f, 0.3f), new Vector2(0.6f, 0.42f), new Vector2(0f, 0.42f) }, 16), gold, new Vector3(x, 1.2f, -0.8f), Vector3.one);
                bowl.name = "Feuerschale";
                Prim(PrimitiveType.Sphere, world, Palette.Hot, new Vector3(x, 1.62f, -0.8f), new Vector3(0.8f, 0.3f, 0.8f), 0f).GetComponent<Renderer>().sharedMaterial = ember;
                if (!Fx.Reduced)
                {
                    var fire = Fx.Looping("Feuer", world, new Vector3(0.5f, 0.1f, 0.5f), Palette.LavaGlow, 18f, 0.7f, 1.4f, 0.22f, true, Vector3.up);
                    fire.transform.localPosition = new Vector3(x, 1.75f, -0.8f);
                }
            }

            // A banner over either anvil, one for each faction that may fight there; chains from the dark above.
            for (int side = 0; side < 2; side++)
                foreach (var faction in KombatSim.Factions) banners[side, System.Array.IndexOf(KombatSim.Factions, faction)] = Banner(new Vector3(side == 0 ? -3.4f : 3.4f, 5.6f, 4.55f), faction);
            foreach (var x in new[] { -5.2f, 1.6f, 8.8f })
                for (int k = 0; k < 7; k++)
                {
                    var link = Part(world, "Kette", Torus(0.09f, 0.025f, 10, 4), Toon(Palette.Ink, 0.6f, 0.3f), new Vector3(x, 9.2f - k * 0.17f, 3.6f), Vector3.one, false);
                    link.transform.localRotation = Quaternion.Euler(0f, k % 2 == 0 ? 0f : 90f, 90f);
                }

            // Embers rising in front of the wall.
            if (!Fx.Reduced)
            {
                var sparks = Fx.Looping("Funkenflug", world, new Vector3(22f, 0.2f, 1.5f), Palette.LavaGlow, 7f, 3.2f, 0.7f, 0.07f, true, Vector3.up);
                sparks.transform.localPosition = new Vector3(0f, 0.2f, 3.4f);
            }
            BuildGround();
            StaticBatchingUtility.Combine(world.gameObject);
            ShowBanners();
        }

        void Anvil(Vector3 at, float side)
        {
            var t = new GameObject("Amboss").transform;
            t.SetParent(world, false);
            t.localPosition = at;
            var iron = Toon(Palette.Night, 0.9f, 0.35f);
            Box(t, Palette.Night, new Vector3(0f, 0.25f, 0f), new Vector3(0.5f, 0.5f, 0.45f), 0.9f).GetComponent<Renderer>().sharedMaterial = iron;
            Box(t, Palette.Night, new Vector3(0f, 0.62f, 0f), new Vector3(0.95f, 0.26f, 0.5f), 0.9f).GetComponent<Renderer>().sharedMaterial = iron;
            var horn = Part(t, "Horn", Cone(8), iron, new Vector3(side * 0.47f, 0.62f, 0f), new Vector3(0.13f, 0.4f, 0.13f));
            horn.transform.localRotation = Quaternion.Euler(0f, 0f, -90f * side);
            // A bar of glowing gold on the anvil.
            Box(t, Palette.GoldDeep, new Vector3(-side * 0.1f, 0.79f, 0f), new Vector3(0.4f, 0.08f, 0.14f), 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.GoldDeep, 0f, 0f, Palette.GoldDeep * 1.8f);
        }

        // ---- shared by the scenes that end a fight --------------------------------------------------

        void ResetFatality() { EndNail(); EndFinish(); }

        /// <summary>A repeatable pseudo-random number per coin and channel (the same scene on every device).</summary>
        static float Rnd(int i, int k) { float v = Mathf.Sin(i * 127.1f + k * 311.7f) * 43758.547f; return v - Mathf.Floor(v); }
    }
}

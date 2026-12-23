using System.Collections.Generic;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The arena "Goldschmiede": a stone floor exactly where the rules put the fight (walls at
    /// x −7…7, the floor at y 0), a dark wall with three glowing forge mouths, a channel of molten
    /// gold, anvils, braziers, chains and the banners of both factions. Also two of the fatality
    /// scenes: "Goldene Statue" (the loser turns to gold and bursts into coins) and
    /// "Schattenschlund" (tendrils pull the loser into a pool of shadow); the third is in
    /// KombatGame.Nail.cs. Reduced motion shows each scene's end state at once, with the same result.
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

            // Banners of both factions over the anvils, chains from the dark above.
            Banner(new Vector3(-3.4f, 5.6f, 4.55f), "garde");
            Banner(new Vector3(3.4f, 5.6f, 4.55f), "schatten");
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
            BuildFatalityProps();
            StaticBatchingUtility.Combine(world.gameObject);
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

        void Banner(Vector3 at, string faction)
        {
            var t = new GameObject(faction == "garde" ? "Banner der Garde" : "Banner des Schattenklans").transform;
            t.SetParent(world, false);
            t.localPosition = at;
            bool garde = faction == "garde";
            Cyl(t, Palette.GoldDeep, new Vector3(0f, 1.7f, 0f), 0.05f, 2f, 0.6f).transform.localRotation = Quaternion.Euler(0f, 0f, 90f);
            Box(t, garde ? Palette.GoldDeep : Shadow, new Vector3(0f, 0f, 0f), new Vector3(1.7f, 3.3f, 0.05f), 1f);
            Box(t, garde ? Palette.Gold : Palette.Hold, new Vector3(0f, -1.75f, 0f), new Vector3(1.7f, 0.18f, 0.06f), 0.6f);
            var mark = Toon(garde ? Palette.Ink : Palette.Hold, 0.6f, 0.2f, garde ? (Color?)null : Palette.Hold * 0.8f);
            if (garde)
            {
                // Crown: a band with three spikes.
                Box(t, Palette.Ink, new Vector3(0f, 0.05f, -0.05f), new Vector3(0.9f, 0.26f, 0.03f), 0f).GetComponent<Renderer>().sharedMaterial = mark;
                for (int k = -1; k <= 1; k++)
                {
                    var spike = Part(t, "Zacke", Cone(3), mark, new Vector3(k * 0.36f, 0.18f, -0.05f), new Vector3(0.16f, k == 0 ? 0.55f : 0.42f, 0.03f), false);
                    spike.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
                }
            }
            else
            {
                // Crescent: a bright disc cut by one in the banner's colour.
                Cyl(t, Palette.Hold, new Vector3(0f, 0.2f, -0.05f), 0.48f, 0.02f, 0f).transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                var cut = Cyl(t, Palette.KombatShadowDeep, new Vector3(0.2f, 0.28f, -0.07f), 0.42f, 0.02f, 0f);
                cut.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                cut.GetComponent<Renderer>().sharedMaterial = Toon(Shadow, 0f);
            }
        }

        // ---- fatality scenes ------------------------------------------------------------------------

        /// <summary>Times in ms into the "fatality" phase (as the web view).</summary>
        const float StatueAt = 2900f, SinkFrom = 1300f, SinkTo = 2700f;
        const int CoinCount = 22;

        Transform beam, statueRing, pool, poolRim;
        readonly List<Transform> coins = new();
        readonly List<Transform[]> tendrils = new();
        Material goldStatue;
        readonly Dictionary<Renderer, Material[]> before = new();
        bool burst, puffed;

        void BuildFatalityProps()
        {
            var root = new GameObject("Fatality").transform;
            goldStatue = Toon(Palette.Gold, 1f, 0.6f, Palette.GoldDeep * 0.35f);
            beam = Cyl(root, Palette.Gold, Vector3.zero, 0.5f, 12f, 0f).transform;
            beam.GetComponent<Renderer>().sharedMaterial = Toon(Palette.Gold, 0f, 0f, Palette.Gold * 1.6f);
            beam.GetComponent<Renderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            statueRing = Part(root, "Goldring", Torus(0.55f, 0.06f, 32, 5), Toon(Palette.Gold, 0f, 0f, Palette.Gold * 1.8f), Vector3.zero, Vector3.one, false).transform;
            for (int i = 0; i < CoinCount; i++)
            {
                var c = Cyl(root, Palette.Gold, Vector3.zero, 0.1f, 0.025f, 0.6f).transform;
                c.GetComponent<Renderer>().sharedMaterial = goldStatue;
                coins.Add(c);
            }
            pool = Cyl(root, ShadowDeep, Vector3.zero, 1f, 0.02f, 0f).transform;
            pool.GetComponent<Renderer>().sharedMaterial = Toon(ShadowDeep, 0f);
            poolRim = Part(root, "Rand", Torus(1f, 0.04f, 36, 4), Toon(Palette.Hold, 0f, 0f, Palette.Hold * 1.2f), Vector3.zero, Vector3.one, false).transform;
            var dark = Toon(Shadow, 0.6f);
            var tip = Toon(Palette.Hold, 0f, 0f, Palette.Hold * 1.6f);
            for (int i = 0; i < 5; i++)
            {
                var parts = new Transform[7];
                for (int k = 0; k < parts.Length; k++)
                    parts[k] = Part(root, "Ranke", Ico(), k == parts.Length - 1 ? tip : dark, Vector3.zero, Vector3.one * (0.16f - k * 0.015f), false).transform;
                tendrils.Add(parts);
            }
            HideFatality();
            BuildGround();
        }

        void HideFatality()
        {
            beam.gameObject.SetActive(false); statueRing.gameObject.SetActive(false);
            pool.gameObject.SetActive(false); poolRim.gameObject.SetActive(false);
            foreach (var c in coins) c.gameObject.SetActive(false);
            foreach (var t in tendrils) foreach (var p in t) p.gameObject.SetActive(false);
        }

        void ResetFatality()
        {
            foreach (var pair in before) if (pair.Key) pair.Key.sharedMaterials = pair.Value;
            before.Clear();
            burst = puffed = false;
            EndNail();
            if (beam) HideFatality();
        }

        /// <summary>A repeatable pseudo-random number per coin and channel (the same scene on every device).</summary>
        static float Rnd(int i, int k) { float v = Mathf.Sin(i * 127.1f + k * 311.7f) * 43758.547f; return v - Mathf.Floor(v); }

        void DrawFatality(float dt)
        {
            if (sim.finisher != "fatality" || sim.winner == null || sim.loser == null || (sim.phase != "fatality" && sim.phase != "end")) { if (before.Count > 0 || burst) { ResetFatality(); } return; }
            int w = Seat(sim.winner), l = Seat(sim.loser);
            if (w < 0 || l < 0) return;
            string scene = sim.Finisher()?.id;
            if (scene == "nagel") { if (nail != null) NailEffects(nail); return; }
            var loser = views[l];
            float age = sim.phase == "end" || Fx.Reduced ? 99999f : (float)(sim.time - sim.phaseAt);
            float x = loser.root.position.x;
            if (scene == "statue") Statue(loser, x, age);
            else Swallow(loser, x, age);
        }

        void Statue(View loser, float x, float age)
        {
            // A narrow beam of light behind the body (the loser stays in view), a gold ring rising over it,
            // then gold from head to toe.
            float light = Smooth(age / 300f) * (1f - Smooth((age - 1200f) / 500f));
            beam.gameObject.SetActive(light > 0.01f);
            if (light > 0.01f) { beam.position = new Vector3(x, 6f, 0.55f); beam.localScale = new Vector3(0.34f * light, 6f, 0.34f * light); }
            float rise = Smooth((age - 500f) / 1600f);
            statueRing.gameObject.SetActive(rise > 0f && rise < 1f);
            if (rise > 0f && rise < 1f) { statueRing.position = new Vector3(x, 0.05f + rise * 1.9f, 0f); statueRing.rotation = Quaternion.identity; }
            if (age >= 1300f && !loser.frozen)
            {
                loser.frozen = true;
                foreach (var r in loser.figure.GetComponentsInChildren<Renderer>(true))
                {
                    if (!before.ContainsKey(r)) before[r] = r.sharedMaterials;
                    var mats = new Material[r.sharedMaterials.Length];
                    for (int i = 0; i < mats.Length; i++) mats[i] = goldStatue;
                    r.sharedMaterials = mats;
                }
                if (loser.figure.animator) loser.figure.animator.speed = 0f;
                if (age < 99999f) { Fx.Glow(loser.root.position, Palette.Gold, 30); Sfx.Play("chime", 0.9f, 0.8f); }
            }
            // Cracks: the statue trembles before it bursts.
            if (age >= 2100f && age < StatueAt && !Fx.Reduced) loser.figure.transform.localPosition = new Vector3(Random.Range(-0.02f, 0.02f), 0f, 0f);
            else loser.figure.transform.localPosition = Vector3.zero;
            if (age >= StatueAt && !burst)
            {
                burst = true;
                loser.statueBurst = true;
                if (age < 99999f)
                {
                    Fx.Sparks(loser.root.position, Palette.Gold, 40); Fx.Glow(loser.root.position, Palette.Paper, 20);
                    Sfx.Play("break", 1f, 0.9f); Sfx.Play("chime", 1f, 1.4f); Shake(0.5f);
                }
            }
            // Coins fly and come to rest on the floor (thrown parabolas, flat once landed).
            float tau = (age - StatueAt) / 1000f;
            for (int i = 0; i < coins.Count; i++)
            {
                var c = coins[i];
                c.gameObject.SetActive(tau >= 0f);
                if (tau < 0f) continue;
                const float grav = 14f;
                float x0 = x + (Rnd(i, 1) - 0.5f) * 0.5f, y0 = 0.2f + Rnd(i, 2) * 1.7f, vx = (Rnd(i, 3) - 0.5f) * 6f, vy = 1.5f + Rnd(i, 4) * 5.5f;
                float land = (vy + Mathf.Sqrt(vy * vy + 2f * grav * y0)) / grav, tt = Mathf.Min(tau, land);
                float cx = Mathf.Clamp(x0 + vx * tt, (float)KombatSim.ArenaX0, (float)KombatSim.ArenaX1), cy = Mathf.Max(0.015f, y0 + vy * tt - 0.5f * grav * tt * tt);
                bool flying = tau < land;
                c.position = new Vector3(cx, cy, (Rnd(i, 5) - 0.5f) * 0.8f);
                c.rotation = flying ? Quaternion.Euler(age * 0.9f + i * 40f, i * 25f, 90f) : Quaternion.Euler(0f, i * 37f, 0f);
            }
        }

        void Swallow(View loser, float x, float age)
        {
            // A pool of shadow opens under the loser, tendrils rise and pull them down, the pool closes in smoke.
            float r = Smooth(age / 700f) * (1f - Smooth((age - 2800f) / 500f)) * 1.3f;
            pool.gameObject.SetActive(r > 0.01f); poolRim.gameObject.SetActive(r > 0.01f);
            if (r > 0.01f)
            {
                pool.position = new Vector3(x, 0.012f, 0f); pool.localScale = new Vector3(2f * r, 0.01f, 1.2f * r); // unit cylinder: diameter 1, height 2
                poolRim.position = new Vector3(x, 0.02f, 0f); poolRim.localScale = new Vector3(r, 1f, r * 0.6f); poolRim.rotation = Quaternion.identity;
            }
            float height = Smooth((age - 400f) / 800f) * (1f - Smooth((age - 2600f) / 400f)) * 2.2f;
            float now = Fx.Reduced ? 0f : age;
            for (int i = 0; i < tendrils.Count; i++)
            {
                var parts = tendrils[i];
                float bx = x + (i - 2) * 0.24f, bz = (i % 2 == 0 ? -0.25f : 0.2f);
                for (int k = 0; k < parts.Length; k++)
                {
                    var p = parts[k];
                    p.gameObject.SetActive(height > 0.02f);
                    if (height <= 0.02f) continue;
                    float f = (k + 1f) / parts.Length;
                    float sway = Mathf.Sin(now / 180f + i * 1.7f + f * 2f) * 0.28f * f;
                    p.position = new Vector3(bx + sway, height * f * (0.65f + 0.35f * Rnd(i, 11)), bz);
                }
            }
            loser.sink = Smooth((age - SinkFrom) / (SinkTo - SinkFrom)) * 2.3f;
            if (age >= 2800f && !puffed)
            {
                puffed = true;
                if (age < 99999f) { Fx.Dust(new Vector3(x, 0.3f, 0f), Shadow, 30); Fx.Dust(new Vector3(x, 0.3f, 0f), Palette.Hold, 10); Sfx.Play("whoosh", 0.9f, 0.5f); }
            }
        }
    }
}

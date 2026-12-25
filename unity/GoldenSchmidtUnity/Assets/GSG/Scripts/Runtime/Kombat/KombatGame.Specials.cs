using System.Collections.Generic;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The special attacks on stage: what runs, from when, and the parts all of them are drawn with. The looks follow the
    /// approved preview (src/three/specialEffects.ts): each effect is a function of its age in the time of the rules, so
    /// pausing, single steps and corrected snapshots need no care. Drawing only: the rules own every hit.
    /// Reduced motion keeps what an attack is and drops what only moves. The attacks: KombatGame.SpecialsBase.cs (those both
    /// factions had from the start) and KombatGame.SpecialsDraw.cs (those with a direction or in the air, and the steps).
    /// </summary>
    public partial class KombatGame
    {
        /// <summary>One attack on stage. Times in ms of the rules, NaN as long as they have not come.</summary>
        sealed class Special
        {
            /// <summary>The clip of the attack ("step" for both steps, "burst" for the light where a blow hits, "boost" for the glow of a boosted one).</summary>
            public string id;
            public int by, face, seed, cues;
            /// <summary>Start of the move or of its shot, the moment the shot leaves, ends or lands, the hit, and when what is left dissolves.</summary>
            public double at, cast = double.NaN, gone = double.NaN, hit = double.NaN, end = double.NaN;
            public bool live, struck, broken;
            /// <summary>Paid with a third of the meter: bigger and brighter.</summary>
            public bool boost;
            /// <summary>Tells the stun of this hit from a later one (hurtAt of the opponent).</summary>
            public double hurt;
            public Vector3 from, to, foeAt;
            /// <summary>Place of the shot, and its age (s) when it was there.</summary>
            public float x, y, flown, life = 9f;
            /// <summary>Lists of flames made once, the blow whose limb burns, and whether that is a foot.</summary>
            public List<Puff> fire, burst; public string act; public bool foot;
            public readonly Trail body = new(), limb = new(), other = new();
        }

        /// <summary>Where something was, for the tails behind it.</summary>
        sealed class Trail
        {
            readonly Vector3[] at = new Vector3[48]; readonly double[] when = new double[48];
            int count;
            public bool Empty => count == 0;
            public void Add(double t, Vector3 p)
            {
                if (count > 0 && t <= when[count - 1]) return;
                if (count == at.Length)
                {
                    System.Array.Copy(at, 12, at, 0, count - 12); System.Array.Copy(when, 12, when, 0, count - 12);
                    count -= 12;
                }
                at[count] = p; when[count++] = t;
            }
            public Vector3 At(double t)
            {
                int i = count - 1;
                while (i > 0 && when[i - 1] > t) i--;
                if (i <= 0 || t >= when[i]) return at[Mathf.Max(0, i)];
                return Vector3.Lerp(at[i - 1], at[i], (float)((t - when[i - 1]) / (when[i] - when[i - 1])));
            }
        }

        // The arena's grading turns bright gold to lemon and cream; less green and blue keeps it gold.
        static readonly Color Amber = new(1.3f, .84f, .7f), GoldInk = Palette.SpellGold.linear * Amber, GoldWarm = Palette.SpellGoldWarm.linear * Amber, GoldLight = Palette.SpellGoldLight.linear * new Color(1.5f, 1.12f, .7f),
            ShadowInk = Palette.SpellShadow.linear, ShadowMid = Palette.SpellShadowMid.linear, Violet = Palette.SpellViolet.linear * 1.5f,
            VioletDeep = Palette.SpellVioletDeep.linear * 1.3f, VioletLight = Palette.SpellVioletLight.linear * new Color(1.05f, .95f, 1.3f),
            DustInk = Color.Lerp(Palette.StoneShadow, Palette.Stone, .5f).linear * .8f, AirInk = Palette.Paper.linear;

        readonly List<Special> specials = new();
        EffectBrush brush;
        SolidBrush goldParts, bronzeParts, steelParts, edgeParts;
        SolidBrush.Part disc, rim, star, hoop, linkPart, crescent, crescentEdge, shaftPart, eyePart, coinPart, crownPlate;
        Crater[] specialCraters;
        double specialNow;
        bool specialsDue;
        int specialSeed;

        void BuildSpecials()
        {
            brush = new EffectBrush("Effekte"); flames = new PuffBrush("Flammen"); BuildFire();
            goldParts = new SolidBrush("Gold", Toon(Palette.SpellGold, 0f, .3f, Palette.KombatBronze * .35f));
            bronzeParts = new SolidBrush("Bronze", Toon(Color.Lerp(Palette.GoldDeep, Palette.KombatBronze, .6f), 0f, .3f));
            steelParts = new SolidBrush("Schattenstahl", Toon(Palette.SpellShadowMid, 0f, .5f, Palette.SpellVioletDeep * .10f));
            edgeParts = new SolidBrush("Schneide", Toon(Palette.SpellViolet, 0f, 0f, Palette.SpellViolet * 1.5f), false);
            disc = Turned(new Vector2(0f, -.015f), new Vector2(.15f, -.015f), new Vector2(.15f, .015f), new Vector2(0f, .015f));
            rim = new SolidBrush.Part(Torus(.15f, .022f, 28, 6));
            star = new SolidBrush.Part(Ico());
            hoop = new SolidBrush.Part(Torus(1f, .02f, 40, 5));
            linkPart = new SolidBrush.Part(Torus(.036f, .0135f, 10, 5));
            crescent = Crescent(.215f, .095f, .034f);
            crescentEdge = Crescent(.238f, .052f, .012f);
            shaftPart = Turned(new Vector2(0f, -.10f), new Vector2(.026f, -.10f), new Vector2(.02f, .10f), new Vector2(0f, .10f));
            eyePart = new SolidBrush.Part(Torus(.036f, .012f, 12, 5));
            crownPlate = CrownPlate();
            coinPart = Turned(new Vector2(0f, -.11f), new Vector2(1f, -.11f), new Vector2(1f, .11f), new Vector2(0f, .11f));
        }

        /// <summary>A turned part with hard edges: every step of the profile has its own surface.</summary>
        static SolidBrush.Part Turned(params Vector2[] profile) => new(Lathed(12, profile));

        static Mesh Lathed(int sides, params Vector2[] profile)
        {
            var parts = new CombineInstance[profile.Length - 1];
            for (int i = 0; i < parts.Length; i++) parts[i] = new CombineInstance { mesh = Lathe(new[] { profile[i], profile[i + 1] }, sides), transform = Matrix4x4.identity };
            var m = new Mesh { name = "Drehteil" };
            m.CombineMeshes(parts);
            return m;
        }

        /// <summary>A sickle blade in the plane of x and y, open towards -x.</summary>
        static SolidBrush.Part Crescent(float r, float thick, float deep)
        {
            const int n = 22;
            const float a0 = 1.55f, a1 = -2.05f;
            var v = new List<Vector3>(); var t = new List<int>();
            Vector3 On(int i, bool outer, float z)
            {
                float s = (float)i / n, a = Mathf.Lerp(a0, a1, s), k = outer ? r : r - thick * Mathf.Pow(Mathf.Sin(Mathf.PI * s), .75f);
                return new Vector3(Mathf.Cos(a) * k, Mathf.Sin(a) * k, z);
            }
            void Face(Vector3 a, Vector3 b, Vector3 c, Vector3 d)
            {
                int k = v.Count;
                v.Add(a); v.Add(b); v.Add(c); v.Add(d);
                t.AddRange(new[] { k, k + 1, k + 2, k + 1, k + 3, k + 2 });
            }
            float z = deep / 2f;
            for (int i = 0; i < n; i++)
            {
                Face(On(i, true, -z), On(i + 1, true, -z), On(i, false, -z), On(i + 1, false, -z));
                Face(On(i + 1, true, z), On(i, true, z), On(i + 1, false, z), On(i, false, z));
                Face(On(i, true, z), On(i + 1, true, z), On(i, true, -z), On(i + 1, true, -z));
                Face(On(i, false, -z), On(i + 1, false, -z), On(i, false, z), On(i + 1, false, z));
            }
            var m = new Mesh { name = "Sichel", vertices = v.ToArray(), triangles = t.ToArray() };
            m.RecalculateNormals();
            return new SolidBrush.Part(m);
        }

        // ---- what runs ------------------------------------------------------------------------------

        static string SpecialOfAct(string act) => act switch
        {
            "gTaler" => "goldCoin", "gSchild" => "goldShield", "gKonter" => "goldCounter", "gSturz" => "goldRise", "gDive" => "goldDive", "gMeteor" => "goldMeteor",
            "sKlinge" => "shadowBlade", "sKette" => "chainHook", "sRutsch" => "shadowSlide", "sSchritt" => "shadowStep", "sPort" => "portKick", "sMond" => "shadowMoon",
            "fBall" => "fireBall", "fGift" => "gasThrow", "fSprung" => "fireLeap", "fPuls" => "firePulse", "fHaken" => "fireWheel", "fDive" => "fireDive", "fMeteor" => "fireMeteor", "fThrow" => "fireThrow",
            _ => KombatSim.IsStep(act) ? "step" : null
        };
        static string SpecialOfShot(string kind) => kind switch
        {
            "taler" => "goldCoin", "bann" => "goldBind", "statue" => "goldStatue", "klinge" => "shadowBlade", "kette" => "chainHook", "fontaene" => "shadowGeyser", "feuerball" => "fireBall", "gift" => "gasThrow", _ => null
        };
        /// <summary>Drawn here with an effect of its own: no general sparkle around the fighter, which the supers keep.</summary>
        static bool OwnLook(string act) => SpecialOfAct(act) != null || act is "gBann" or "gStatue" or "sFontaene";
        /// <summary>The move of a shot that is already seen in the hand before it leaves; else null.</summary>
        static string WindUpOf(string id) => id switch { "goldCoin" => "gTaler", "shadowBlade" => "sKlinge", "chainHook" => "sKette", "fireBall" => "fBall", "gasThrow" => "fGift", _ => null };
        /// <summary>A shot of the rules, which ends and hits on its own; the others are moves of the body.</summary>
        static bool IsShot(string id) => id is "goldCoin" or "goldBind" or "goldStatue" or "shadowBlade" or "chainHook" or "shadowGeyser" or "fireBall" or "gasThrow";
        /// <summary>A blow of the body that gets light of its own where it hits.</summary>
        static bool Bursts(string act) => act is "gSturz" or "gDive" or "gKonter" or "sRutsch" or "sSchritt" or "sPort" or "sMond" or "fSprung" or "fHaken" or "fDive" or "fSuper";

        /// <summary>The attack that began at this time. A corrected snapshot may move the start by a step of the rules.</summary>
        Special Running(string id, int by, double at, double slack)
        {
            foreach (var s in specials) if (s.id == id && s.by == by && System.Math.Abs(s.at - at) <= slack) return s;
            return null;
        }

        Special Stage(string id, int by, double at)
        {
            var b = sim.players[by]; var v = views[by];
            var s = new Special { id = id, by = by, at = at, face = b.face, seed = ++specialSeed, from = v.root.position, to = v.root.position, x = v.root.position.x };
            specials.Add(s);
            return s;
        }

        /// <summary>Before the fighters move on: which attacks began, whose shot is gone and whom it caught.</summary>
        void TrackSpecials(double now)
        {
            specialNow = now;
            // The clock of a new or corrected fight may run behind the last one.
            for (int i = specials.Count - 1; i >= 0; i--) if (specials[i].at > now + 300) specials.RemoveAt(i); else specials[i].live = false;
            for (int i = 0; i < views.Count; i++)
            {
                var b = sim.players[i];
                if (sim.gone[i] || SpecialOfAct(b.act) is not { } id) continue;
                var s = Running(id, i, b.actAt, 200);
                if (s == null && now - b.actAt < 250)
                {
                    s = Stage(id, i, b.actAt);
                    if (b.act.EndsWith("Evade")) s.face = -s.face; // Along the way, not the look.
                }
                if (s == null) continue;
                s.at = b.actAt; s.boost = b.boost;
                if (WindUpOf(id) == null || double.IsNaN(s.cast)) s.live = true;
            }
            TrackLimbs(now);
            foreach (var shot in sim.shots)
            {
                int by = Seat(shot.owner);
                if (by < 0 || SpecialOfShot(shot.kind) is not { } id) continue;
                var windUp = WindUpOf(id);
                var s = windUp != null ? specials.FindLast(o => o.id == id && o.by == by && shot.born - o.at is >= 0 and < 700) : Running(id, by, shot.born, 200);
                if (s == null)
                {
                    s = Stage(id, by, windUp != null ? shot.born - KombatSim.Moves[windUp].shotAt : shot.born);
                    if (views[by].figure.Hand) s.from = views[by].figure.Hand.position;
                }
                if (windUp == null) s.at = shot.born;
                if (double.IsNaN(s.cast)) s.face = shot.vx != 0 ? System.Math.Sign(shot.vx) : s.face;
                s.boost = shot.boost; s.life = KombatSim.ShotOf(shot.kind, shot.boost).life is var life && life > 0 ? Sec(life) : 9f;
                s.cast = shot.born; s.live = true; s.gone = double.NaN;
                // Exactly where the shot is at the drawn moment, between two steps of the rules as well.
                s.x = (float)(shot.x + shot.vx * (now - sim.time) / 1000); s.y = (float)shot.y; s.flown = Sec(now - shot.born); s.foeAt = new Vector3(s.x, s.y + .03f, 0f);
            }
            foreach (var s in specials)
            {
                if (!IsShot(s.id)) continue;
                if (!s.live && double.IsNaN(s.gone)) s.gone = sim.time;
                if (double.IsNaN(s.gone) || double.IsNaN(s.cast) || s.struck) continue;
                var foe = sim.players[1 - s.by];
                // The room may tell the hit one snapshot after the shot is gone.
                if (now - s.gone > 350 || foe.hurtAt < s.gone - 160 || foe.hurtAt < s.cast || foe.stun is not ("hit" or "air")) continue;
                s.struck = true; s.hurt = s.hit = foe.hurtAt;
                s.to = views[1 - s.by].root.position;
                // The way is drawn, so the correction of an online snapshot must not add to it.
                if (s.id == "chainHook") views[1 - s.by].offset.x = 0f;
            }
        }

        /// <summary>Every blow of the Flammenteufel leaves flames behind.</summary>
        void TrackLimbs(double now)
        {
            for (int i = 0; i < views.Count; i++)
            {
                var b = sim.players[i];
                if (sim.gone[i] || b.Faction != "flammen" || KombatSim.IsUlti(b.act) || SpecialOfAct(b.act) != null || !KombatMotion.Strikes.TryGetValue(b.act, out var clips) || now - b.actAt > 250 || Running("limb", i, b.actAt, 200) != null) continue;
                var s = Stage("limb", i, b.actAt); s.act = b.act; s.foot = clips[0].Contains("ick") || clips[0] == "sweep";
            }
        }

        /// <summary>The Goldbann still holds this fighter.</summary>
        bool Bound(int index)
        {
            var b = sim.players[index];
            foreach (var s in specials) if (s.id == "goldBind" && s.by != index && s.struck && b.stun == "hit" && b.hurtAt == s.hurt) return true;
            return false;
        }

        /// <summary>The Schattenkette moves the hooked fighter at once in the rules; the eye needs the way.</summary>
        float Hauled(int index, float x, double now)
        {
            var b = sim.players[index];
            foreach (var s in specials)
                if (s.id == "chainHook" && s.by != index && s.struck && b.hurtAt == s.hurt && b.stun == "hit")
                    return Mathf.Lerp(s.to.x, x, Smooth((Sec(now - s.hit) - .06f) / .21f));
            return x;
        }

        void ClearSpecials()
        {
            specials.Clear();
            EndUlti(); EndKiss();
            if (specialCraters != null) foreach (var c in specialCraters) c.Hide();
            foreach (var g in guardians) if (g != null) g.root.gameObject.SetActive(false);
        }

        /// <summary>After the poses of this frame, as hands and feet carry chains and tails.</summary>
        void LateSpecials()
        {
            if (!specialsDue) return;
            specialsDue = false;
            brush.Begin(cam); flames.Begin(cam);
            foreach (var f in fluids.Values) f.Begin();
            goldParts.Begin(); bronzeParts.Begin(); steelParts.Begin(); edgeParts.Begin();
            for (int i = 0; i < 2; i++) { craterOf[i] = null; if (guardians[i] != null) guardians[i].used = false; }
            foreach (var s in specials) s.broken = !DrawSpecial(s, specialNow);
            specials.RemoveAll(s => s.broken);
            for (int i = 0; i < 2; i++)
            {
                if (craterOf[i] == null) specialCraters[i].Hide();
                if (guardians[i] != null) guardians[i].root.gameObject.SetActive(guardians[i].used);
            }
            DrawFogs(specialNow); LateUlti(); LateKiss(); LateFinish(); DrawShieldFires();
            brush.End(); flames.End();
            foreach (var f in fluids.Values) f.End();
            goldParts.End(); bronzeParts.End(); steelParts.End(); edgeParts.End();
        }
        readonly Special[] craterOf = new Special[2];

        /// <summary>True once when the time comes; not for moments that passed long ago (joining late, long pauses).</summary>
        static bool Cue(Special s, int number, float age)
        {
            if (age < 0f || (s.cues & 1 << number) != 0) return false;
            s.cues |= 1 << number;
            return age < .25f;
        }

        // ---- parts ------------------------------------------------------------------------------------

        static float Sec(double ms) => (float)(ms / 1000);
        /// <summary>From 0 to 1 between two times, eased at both ends.</summary>
        static float Over(float t, float a, float b) => Smooth((t - a) / (b - a));
        static float Out(float u) => Ease.OutCubic(u);

        /// <summary>The same number for the same effect, part and use.</summary>
        static float Rnd(int seed, int i, int k)
        {
            float v = Mathf.Sin(i * 127.1f + k * 311.7f + seed % 97 * 74.7f) * 43758.547f;
            return v - Mathf.Floor(v);
        }

        /// <summary>Soft clouds that swell away from a place.</summary>
        void Smoke(int seed, float age, Vector3 at, Color color, int count, float size, float wide, float up, float life, float tall = 0f, float cover = .85f)
        {
            if (age < 0f || age > life * 1.2f) return;
            if (Fx.Reduced) count = (count + 2) / 3;
            for (int i = 0; i < count; i++)
            {
                float u = age / (life * (.65f + .5f * Rnd(seed, i, 1)));
                if (u >= 1f) continue;
                float e = Fx.Reduced ? .5f : Out(u), a = (i + Rnd(seed, i, 2)) / count * Mathf.PI * 2f, r = size * .3f + wide * (.5f + Rnd(seed, i, 3)) * e;
                var p = at + new Vector3(Mathf.Cos(a) * r, tall * (Rnd(seed, i, 4) - .5f) + up * (.3f + Rnd(seed, i, 5)) * e, Mathf.Sin(a) * r);
                float s = size * (.7f + .6f * Rnd(seed, i, 6)) * (.5f + e) * 1.15f, turn = Rnd(seed, i, 7) * 6f + (Rnd(seed, i, 8) - .5f) * 3f * e;
                brush.Spot(p, s, s, color * (.75f + .6f * Rnd(seed, i, 9)), cover * Mathf.Min(1f, u * 14f) * Mathf.Pow(1f - u, 1.3f), EffectBrush.Form.Cloud, turn, Rnd(seed, i, 10) * 40f);
            }
        }

        /// <summary>A flash of light at one place.</summary>
        void Flash(float age, Vector3 at, Color color, float size, float life = .16f)
        {
            float u = age / life;
            if (Fx.Reduced || u < 0f || u >= 1f) return;
            float s = size * (.6f + .8f * Out(u * 1.5f)), a = Mathf.Pow(1f - u, 1.2f);
            brush.Spot(at, s, s, color, a * .9f, EffectBrush.Form.Light);
            brush.Spot(at, s * .5f, s * .5f, color.b > color.r ? VioletLight : GoldLight, a * .9f, EffectBrush.Form.Light);
        }

        /// <summary>Splinters thrown from a place: they fly, fall and burn out.</summary>
        void Splinters(int seed, float age, Vector3 at, Color color, int count, float speed, float up, float life, float size, Vector3 along = default)
        {
            if (Fx.Reduced || age < 0f || age > life * 1.2f) return;
            const float g = 9.81f * .6f;
            for (int i = 0; i < count; i++)
            {
                float u = age / (life * (.55f + .6f * Rnd(seed, i, 1)));
                if (u >= 1f) continue;
                var v = Fling(seed, i, speed, up) + along * (.5f + Rnd(seed, i, 5));
                float k = size * (.5f + .9f * Rnd(seed, i, 6)) * (1f - u * u * u);
                var p = at + v * (age * (1f - .35f * u)) + Vector3.down * (g / 2f * age * age);
                p.y = Mathf.Max(k, p.y);
                v.y -= g * age;
                brush.Splinter(p, v.normalized, k * 4.5f * (1f - .6f * u), k * .5f, color, 1f);
            }
        }

        static Vector3 Fling(int seed, int i, float speed, float up)
        {
            float a = Rnd(seed, i, 2) * Mathf.PI * 2f, h = Rnd(seed, i, 3) * 2f - 1f, r = Mathf.Sqrt(1f - h * h);
            var v = new Vector3(Mathf.Cos(a) * r, h, Mathf.Sin(a) * r) * (speed * (.35f + .9f * Rnd(seed, i, 4)));
            v.y += up * (.4f + .8f * Rnd(seed, i, 7));
            return v;
        }

        /// <summary>A ring of light that runs over the floor.</summary>
        void Shock(float age, float x, float size, Color color, float life = .32f)
        {
            float u = age / life;
            if (Fx.Reduced || u < 0f || u >= 1f) return;
            float r = size * (.25f + .85f * Out(u));
            brush.Ring(new Vector3(x, .024f, 0f), Vector3.right * r, Vector3.forward * r, .82f, color, .9f * (1f - u), .4f);
        }

        /// <summary>So long (ms) a tail fades after the end; it stays with the body, which a hit stop may have held back.</summary>
        const float TailFade = 90f;
        /// <summary>A tail behind something that moves fast: thick and bright at the head, thin and clear at the end.</summary>
        void Comet(Trail trail, double now, double from, double to, float size, float reach, Color outer, Color inner)
        {
            const int rows = 30;
            const float fade = TailFade;
            if (Fx.Reduced || trail.Empty || now <= from || now >= to + fade) return;
            double tip = now, tail = System.Math.Max(from, now - reach * 1000);
            if (tail >= tip) return;
            float rest = 1f - Mathf.Max(0f, (float)(now - to)) / fade;
            for (int layer = 0; layer < 2; layer++)
            {
                for (int i = 0; i < rows; i++)
                {
                    float s = i / (rows - 1f), flicker = 1f + .12f * Mathf.Sin(i * .8f + Sec(now) * 60f);
                    brush.way[i] = trail.At(tip - (tip - tail) * s) + Vector3.back * (.02f * layer);
                    brush.wide[i] = size * (layer == 0 ? 1f : .5f) * Mathf.Pow(1f - s, .8f) * Mathf.Min(1f, Mathf.Sqrt(i / 5f)) * flicker * (.5f + .5f * rest);
                    brush.cover[i] = Mathf.Min(1f, 1.5f * Mathf.Pow(1f - s, 1.1f)) * rest * .95f;
                }
                brush.Ribbon(rows, layer == 0 ? outer : inner, layer == 0 ? .9f : .8f, .75f);
            }
        }

        /// <summary>The chest of a fighter as drawn.</summary>
        Vector3 Chest(int index) => views[index].root.position + Vector3.up * (1.16f - Half);
    }
}

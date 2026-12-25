using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The looks of the special attacks with a direction or in the air and of the two steps: the Goldene Garde binds, guards
    /// and falls in gold, the Schattenklan throws a chain of links, tears the ground open and vanishes in smoke. The other
    /// six: KombatGame.SpecialsBase.cs. Parts and what runs when: KombatGame.Specials.cs. Lengths in metres, ages in seconds since the moment named in each method.
    /// </summary>
    public partial class KombatGame
    {
        static readonly string[] FootRNames = { "foot_r", "FootR", "Foot.R", "foot.R" };
        static readonly string[] FootLNames = { "foot_l", "FootL", "Foot.L", "foot.L" };

        /// <summary>One frame of an attack; false once nothing of it is left.</summary>
        bool DrawSpecial(Special s, double now) => s.id switch
        {
            "goldCoin" => DrawTaler(s, now),
            "goldShield" => DrawShield(s, now),
            "goldCounter" => DrawCounter(s, now),
            "goldRise" => DrawRise(s, now),
            "shadowBlade" => DrawBlade(s, now),
            "shadowSlide" => DrawSlide(s, now),
            "shadowStep" => DrawShadowStep(s, now),
            "goldBind" => DrawBind(s, now),
            "goldStatue" => DrawStatue(s, now),
            "goldDive" => DrawDive(s, now),
            "chainHook" => DrawChain(s, now),
            "shadowGeyser" => DrawGeyser(s, now),
            "portKick" => DrawPort(s, now),
            "goldMeteor" => DrawGoldMeteor(s, now),
            "shadowMoon" => DrawMoon(s, now),
            "fireBall" => DrawFireBall(s, now), "gasThrow" => DrawGas(s, now), "fireLeap" => DrawFireLeap(s, now), "firePulse" => DrawFirePulse(s, now), "fireWheel" => DrawFireWheel(s, now),
            "fireDive" => DrawFireDive(s, now), "fireMeteor" => DrawFireMeteor(s, now), "fireThrow" => DrawFireThrow(s, now), "limb" => DrawLimbFire(s, now),
            "step" => DrawStep(s, now),
            "boost" => DrawBoost(s, now),
            _ => DrawBurst(s, now)
        };

        /// <summary>Light where a blow of the body hits.</summary>
        void Burst(int by, Vector3 at, double now)
        {
            var s = Stage("burst", by, now);
            s.from = at; s.boost = sim.players[by].boost;
        }
        bool DrawBurst(Special s, double now)
        {
            float t = Sec(now - s.at), more = s.boost ? 1.5f : 1f; var (outer, inner) = LightOf(views[s.by].faction);
            if (views[s.by].faction == "flammen") { Boom(s, t, s.from, more * .8f); return t < .8f; }
            Flash(t, s.from, outer, 1.2f * more);
            if (s.boost) Shock(t, s.from.x, 1.3f, outer);
            Splinters(s.seed, t, s.from, inner, s.boost ? 44 : 24, 2.3f * more, .4f, .35f, .026f);
            return t < .5f;
        }

        // ---- boosted (Block + Spezial) -------------------------------------------------------------------

        /// <summary>The paid third of the meter: it bursts out of the body, then flames of the faction's colour run up it as long as the move lasts.</summary>
        bool DrawBoost(Special s, double now)
        {
            const float fade = .22f;
            float t = Sec(now - s.at); bool calm = Fx.Reduced;
            var v = views[s.by]; var (outer, inner) = LightOf(v.faction);
            if (double.IsNaN(s.end) && !sim.players[s.by].boost && t > .05f) s.end = now;
            float rest = double.IsNaN(s.end) ? 1f : 1f - Sec(now - s.end) / fade;
            Flash(t, s.from, outer, 2.1f, .2f);
            Shock(t, s.from.x, 1.25f, outer, .34f);
            Splinters(s.seed, t, s.from, inner, 34, 2.6f, 1.2f, .42f, .028f);
            float u = t / .24f;
            if (!calm && u < 1f) { float r = .3f + .95f * Out(u); brush.Ring(s.from + Vector3.back * .35f, Vector3.right * r, Vector3.up * r, .88f, inner, .9f * Mathf.Pow(1f - u, 1.4f), .45f); }
            if (rest <= 0f) return t < .6f;
            if (v.hidden) return true;
            var hips = BonesOf(v).hips; var at = hips ? hips.position : v.root.position;
            float on = Mathf.Min(1f, t / .06f) * rest;
            // Behind the body, so the pose stays readable.
            brush.Spot(at + new Vector3(0f, .12f, .45f), 1.35f, 2.05f, outer, .5f * on, EffectBrush.Form.Light);
            if (calm) return true;
            for (int i = 0; i < 12; i++)
            {
                float k = Mathf.Repeat(t * (1.7f + .8f * Rnd(s.seed, i, 1)) + Rnd(s.seed, i, 2), 1f), side = (i + .5f) / 12f * 2f - 1f;
                var foot = at + new Vector3(side * .42f, -.85f + 1.45f * k, .22f + .2f * Rnd(s.seed, i, 3));
                float tall = .30f + .34f * Rnd(s.seed, i, 4);
                for (int j = 0; j < 6; j++)
                {
                    float w = j / 5f;
                    brush.way[j] = foot + new Vector3(.07f * Mathf.Sin(t * 19f + i * 1.7f + w * 4f) * w - side * .16f * w, tall * w, 0f);
                    brush.wide[j] = .062f * Mathf.Sin(Mathf.PI * Mathf.Clamp(.18f + .82f * w, 0f, .985f));
                    brush.cover[j] = 1f - w;
                }
                brush.Ribbon(6, i % 3 == 0 ? inner : outer, .85f * on * Mathf.Sin(Mathf.PI * k), .7f);
            }
            return true;
        }

        void Crack(Special s, float x, float size, float age, float stay)
        {
            craterOf[s.by] = s;
            specialCraters[s.by].Draw(new Vector3(x, 0f, 0f), size, age, stay);
        }

        // ---- Goldene Garde -----------------------------------------------------------------------------

        /// <summary>Goldbann: a coin of light flies out, opens into three bands around the opponent and bursts when the spell ends.</summary>
        bool DrawBind(Special s, double now)
        {
            const float open = .05f;
            float t = Sec(now - s.at), left = double.IsNaN(s.gone) ? -1f : Sec(now - s.gone);
            var shotAt = Path(s, t);
            Flash(t + .02f, s.from, GoldInk, .85f);
            if (Cue(s, 0, t)) Sfx.Play("chime", .5f, 1.5f);
            var spot = Chest(1 - s.by);
            float after = s.struck ? Sec(now - s.hit) : left;
            if (left < 0f || (s.struck && after < open))
            {
                var at = s.struck ? Vector3.Lerp(Path(s, Sec(s.hit - s.at)), spot, after / open) : shotAt;
                s.to = at;
                if (!Fx.Reduced)
                {
                    const int rows = 20;
                    for (int layer = 0; layer < 2; layer++)
                    {
                        for (int i = 0; i < rows; i++)
                        {
                            float k = i / (rows - 1f);
                            brush.way[i] = Vector3.Lerp(at, Path(s, Mathf.Max(0f, t - .14f)), k);
                            brush.wide[i] = .17f * (layer == 0 ? 1f : .5f) * Mathf.Pow(1f - k, .8f) * (1f + .14f * Mathf.Sin(i * 1.1f + t * 60f));
                            brush.cover[i] = Mathf.Min(1f, 1.5f * Mathf.Pow(1f - k, 1.1f)) * .95f;
                        }
                        brush.Ribbon(rows, layer == 0 ? GoldInk : GoldWarm, layer == 0 ? .9f : .8f, .75f);
                    }
                }
                Coin(at, t, Out((t + .02f) / .06f) * (s.boost ? 1.45f : 1f));
                return true;
            }
            if (!s.struck)
            {
                // Blocked, met by another shot or lost: the coin breaks.
                Flash(left, s.to, GoldInk, 1f);
                Splinters(s.seed, left, s.to, GoldLight, 18, 2f, .5f, .4f, .026f);
                return left < .5f;
            }
            float b = after - open;
            if (double.IsNaN(s.end) && !Bound(1 - s.by)) s.end = now;
            if (Cue(s, 1, b)) { Sfx.Play("chime", .8f, .9f); Sfx.Play("click", .6f, .6f); }
            Flash(b, s.to, GoldInk, 1.5f, .22f);
            float u = b / .22f;
            if (!Fx.Reduced && u < 1f) { float r = .12f + .55f * Out(u); brush.Ring(s.to + Vector3.back * .3f, Vector3.right * r, Vector3.up * r, .86f, GoldLight, .8f * Mathf.Pow(1f - u, 1.5f), .5f); }
            Splinters(s.seed, b, s.to, GoldLight, 30, 2.4f, .6f, .45f, .026f);
            float off = double.IsNaN(s.end) ? -1f : Sec(now - s.end);
            for (int i = 0; i < 3; i++) Band(i, b, off, spot);
            if (off < 0f) return true;
            if (Cue(s, 2, off)) Sfx.Play("break", .5f, 1.6f);
            Splinters(s.seed + 7, off, new Vector3(spot.x, spot.y - .18f, 0f), GoldLight, 46, 2.1f, .9f, .5f, .028f);
            return off < .65f;
        }

        /// <summary>Out of the hand onto the straight way of the shot.</summary>
        static Vector3 Path(Special s, float t)
        {
            var shot = KombatSim.ShotOf("bann", s.boost);
            var line = new Vector3(s.x + (float)shot.speed * s.face * (t - s.flown), (float)shot.y, 0f);
            return Vector3.Lerp(s.from, line, t / .08f);
        }

        void Coin(Vector3 at, float t, float size)
        {
            if (size <= 0f) return;
            // Nearly edge-on to the way it flies, wobbling; two rings of light turn against each other around it.
            var turn = Quaternion.Euler(0f, Fx.Reduced ? 25f : Mathf.Sin(t * 34f) * 52f, 0f);
            var flat = Matrix4x4.TRS(at, turn * Quaternion.Euler(90f, 0f, 0f), Vector3.one * size);
            goldParts.Add(disc, flat); goldParts.Add(rim, flat);
            bronzeParts.Add(star, Matrix4x4.TRS(at, turn, new Vector3(.075f, .075f, .03f) * size));
            for (int i = 0; i < 2; i++)
            {
                var q = Quaternion.AngleAxis(Fx.Reduced ? 20f : t * (i == 0 ? 917f : -745f), Vector3.right) * Quaternion.Euler(0f, i == 0 ? 50f : -50f, 0f);
                float r = (i == 0 ? .25f : .31f) * size;
                brush.Ring(at, q * Vector3.right * r, q * Vector3.up * r, .92f, GoldLight, .95f);
            }
        }

        static readonly float[] BandY = { -.60f, -.18f, .18f }, BandR = { .31f, .36f, .40f }, BandLean = { 9f, -7.5f, 5.7f };

        /// <summary>One of the bands around the opponent: a hoop of light with signs between two edges of gold.</summary>
        void Band(int i, float t, float off, Vector3 spot)
        {
            const int parts = 40;
            float u = (t - i * .03f) / .13f, burst = Mathf.Max(0f, off) / .16f;
            if (u < 0f || burst >= 1f) return;
            bool calm = Fx.Reduced;
            float shut = calm ? 1f : Out(u), snap = calm ? 0f : Mathf.Max(0f, 1f - Mathf.Abs(u - 1.15f) * 2.4f) * .07f, gone = Out(burst);
            float r = BandR[i] * (Mathf.Lerp(2.5f, 1f, shut) - snap) * (1f + .9f * gone), turn = calm ? 0f : (i == 1 ? -1f : 1f) * t * 2.6f;
            var at = spot + Vector3.up * (BandY[i] * shut + (calm ? 0f : Mathf.Sin(t * 7f + i * 2.1f) * .008f));
            var q = Quaternion.Euler(-BandLean[i], 0f, -BandLean[i] * Mathf.Lerp(3f, .6f, shut));
            Vector3 x = q * Vector3.right * r, z = q * Vector3.forward * r, up = q * Vector3.up;
            float cover = Mathf.Min(1f, u * 3f) * (1f - gone);
            Vector3 On(float a) => at + x * Mathf.Cos(a) + z * Mathf.Sin(a);
            for (int k = 0; k < parts; k++)
            {
                Vector3 a = On(k * Mathf.PI * 2f / parts), b = On((k + 1) * Mathf.PI * 2f / parts);
                brush.Patch(a - up * .055f, b - up * .055f, a + up * .055f, b + up * .055f, GoldInk, .72f * cover, .72f * cover);
            }
            // Signs, so one sees the band turn: a stroke with two twigs.
            for (int k = 0; k < 20; k++)
            {
                float a = k * Mathf.PI * 2f / 20f + turn;
                Sign(On(a) - up * .035f, On(a) + up * .035f);
                for (int j = 0; j < 2; j++)
                {
                    float y = -.025f + .05f * Rnd(5, k, j), d = Rnd(6, k, j) < .5f ? -.07f : .07f;
                    Sign(On(a) + up * y, On(a + d) + up * (y + (Rnd(7, k, j) < .5f ? -.018f : .018f)));
                }
            }
            void Sign(Vector3 a, Vector3 b)
            {
                var side = Vector3.Cross(b - a, a - at).normalized * .005f;
                Vector3 lift = (a - at).normalized * .004f;
                brush.Patch(a - side + lift, a + side + lift, b - side + lift, b + side + lift, GoldLight, cover, cover);
            }
            if (burst > .25f) return;
            for (int k = -1; k <= 1; k += 2) goldParts.Add(hoop, Matrix4x4.TRS(at + up * (.058f * k), q, new Vector3(r, 1f, r)));
        }

        /// <summary>The golden guardian of one player: a base human in the guard of the Garde, cast in gold, with shield and spear.</summary>
        sealed class Guardian { public Transform root; public Material metal; public bool used; }
        readonly Guardian[] guardians = new Guardian[2];

        /// <summary>Built with the choice of the faction, so that nothing is loaded during a fight.</summary>
        void BuildGuardian(int index)
        {
            if (guardians[index] != null) return;
            var g = guardians[index] = new Guardian { root = new GameObject("Goldstatue").transform, metal = new Material(Toon(Palette.SpellGold, 1f, .25f, Color.black)) };
            var bronze = Toon(Color.Lerp(Palette.GoldDeep, Palette.KombatBronze, .6f), 1f, .3f);
            Part(g.root, "Sockel", Lathed(8, new Vector2(0f, 0f), new Vector2(.46f, 0f), new Vector2(.40f, .10f), new Vector2(0f, .10f)), bronze, Vector3.zero);
            Part(g.root, "Stufe", Lathed(8, new Vector2(.37f, .10f), new Vector2(.33f, .20f), new Vector2(0f, .20f)), g.metal, Vector3.zero);
            var man = Figure.Spawn("rig_malik", 0, g.root);
            man.transform.localPosition = Vector3.up * .20f;
            man.transform.localScale = Vector3.one * .88f;
            new CombatPose(man, "rig_malik").Fist(true);
            man.Sample("k_fightIdle", 0f);
            if (man.animator) { man.animator.Update(0f); man.animator.enabled = false; }
            man.enabled = false;
            foreach (var r in man.GetComponentsInChildren<Renderer>())
            {
                var cast = new Material[r.sharedMaterials.Length];
                System.Array.Fill(cast, g.metal);
                r.sharedMaterials = cast;
            }
            var shield = new GameObject("Schild").transform;
            shield.SetParent(g.root, false);
            shield.localPosition = new Vector3(.10f, 1.02f, .36f); shield.localRotation = Quaternion.Euler(-3f, 0f, 0f) * Quaternion.Euler(90f, 0f, 0f);
            // The dome bulges forwards (y after the turn), closed towards the body.
            var dome = new Vector2[9];
            for (int i = 0; i < 9; i++) { float a = i * .62f / 8f; dome[8 - i] = new Vector2(Mathf.Sin(a) * .62f, Mathf.Cos(a) * .62f - .50f); }
            Part(shield, "Wölbung", Lathe(dome, 24, true), g.metal, Vector3.zero);
            Part(shield, "Rand", Torus(.36f, .028f, 32, 6), bronze, new Vector3(0f, .005f, 0f));
            Part(shield, "Sonne", Torus(.15f, .016f, 24, 5), bronze, new Vector3(0f, .105f, 0f));
            for (int i = 0; i < 8; i++)
            {
                float a = i * Mathf.PI / 4f;
                var ray = Part(shield, "Strahl", Cone(4), bronze, new Vector3(Mathf.Cos(a) * .18f, .078f, Mathf.Sin(a) * .18f), new Vector3(.026f, .15f, .026f));
                ray.transform.localRotation = Quaternion.FromToRotation(Vector3.up, new Vector3(Mathf.Cos(a), -.25f, Mathf.Sin(a)));
            }
            Part(g.root, "Speer", Lathe(new[] { new Vector2(.018f, 0f), new Vector2(.018f, 2f) }, 8), bronze, new Vector3(-.30f, .20f, .16f));
            Part(g.root, "Spitze", Cone(4), g.metal, new Vector3(-.30f, 2.18f, .16f), new Vector3(.055f, .26f, .025f));
            g.root.gameObject.SetActive(false);
        }

        /// <summary>Goldstatue: the guardian rises out of the ground in a beam of light and bursts into coins.</summary>
        bool DrawStatue(Special s, double now)
        {
            float t = Sec(now - s.at), off = double.IsNaN(s.gone) ? -1f : Sec(now - s.gone), rest = Sec(KombatSim.ShotOf("statue", s.boost).life) - t;
            bool calm = Fx.Reduced;
            var ground = new Vector3(s.x, .12f, 0f);
            var g = guardians[s.by];
            if (g != null && t >= 0f && off < 0f)
            {
                float u = t / .13f, up = calm ? 1f : Out(u), over = calm ? 0f : Mathf.Sin(Mathf.Clamp01((u - .7f) / 1.1f) * Mathf.PI) * .05f;
                float shake = calm ? 0f : Over(-rest, -.22f, 0f) * .012f;
                g.used = true;
                g.root.SetPositionAndRotation(new Vector3(s.x + Mathf.Sin(t * 190f) * shake, Mathf.Lerp(-2.3f, 0f, up) + over, 0f), Quaternion.Euler(0f, s.face * 90f, 0f));
                g.root.localScale = Vector3.one * (s.boost ? 1.2f : 1f);
                g.metal.SetColor("_EmissionColor", Palette.KombatBronze * (.25f + (calm ? 0f : 1.6f * (1f - Over(t, 0f, .35f)) + 1.8f * Over(-rest, -.2f, 0f))));
            }
            // Boosted, a light stays behind it: this one holds against shots.
            if (s.boost && off < 0f) brush.Spot(new Vector3(s.x, 1.15f, .6f), 1.7f, 2.9f, GoldInk, .5f * Mathf.Clamp01(t / .15f) * Mathf.Clamp01(rest / .2f), EffectBrush.Form.Light);
            // Stripes of light out of the ground.
            Rays(s.x, (t + .05f) / .5f, .60f, 2.5f, .55f);
            if (Cue(s, 0, t)) { Sfx.Play("rumble", .55f, 1.5f); Sfx.Play("chime", .5f, .8f); Shake(.25f); }
            Shock(t, s.x, 1f, GoldWarm, .4f);
            Smoke(s.seed, t, ground, DustInk, 16, .42f, .75f, .22f, .7f);
            Splinters(s.seed + 1, t - .02f, ground, GoldLight, 26, 1.3f, 2.6f, .5f, .026f);
            if (off < 0f) return true;
            // Its time is over or it struck: it falls apart into coins.
            if (Cue(s, 1, off)) { Sfx.Play("break", .6f, 1.3f); Sfx.Play("chime", .6f, 1.8f); }
            Flash(off, new Vector3(s.x, 1f, -.3f), GoldInk, 2.2f, .22f);
            Shock(off, s.x, 1.1f, GoldInk, .35f);
            Coins(s.seed, off, new Vector3(s.x, 1f, 0f), new Vector3(.5f, 1.7f, .5f), 80, 1.5f, 1.5f, .7f, .05f);
            return off < .85f;
        }

        /// <summary>Goldsturz: falls like a comet of gold, fist first, and breaks the ground.</summary>
        bool DrawDive(Special s, double now)
        {
            var b = sim.players[s.by]; var v = views[s.by];
            if (double.IsNaN(s.end) || now < s.end + TailFade)
            {
                var hips = BonesOf(v).hips; var fist = v.figure.Hand ? v.figure.Hand.position : v.root.position; var body = hips ? hips.position : v.root.position;
                if (s.body.Empty)
                {
                    // The tail reaches back to where the figure hung in the air.
                    var back = new Vector3(-s.face * 6f, 9f, 0f) * .07f;
                    s.body.Add(now - 70, body + back); s.limb.Add(now - 70, fist + back);
                }
                s.body.Add(now, body); s.limb.Add(now, fist);
                bool lands = b.stun == "" && b.ground;
                if (double.IsNaN(s.end) && (lands || !s.live)) { s.end = now; s.struck = lands; s.x = (float)b.x + fist.x - v.root.position.x; }
            }
            double end = double.IsNaN(s.end) ? now : s.end;
            Comet(s.body, now, s.at - 70, end, .27f, .10f, GoldInk, GoldWarm);
            Comet(s.limb, now, s.at - 70, end, .21f, .08f, GoldInk, GoldWarm);
            if (double.IsNaN(s.end)) return true;
            float t = Sec(now - s.end);
            // `struck` here: it came down on the ground and was not hit out of the air.
            if (!s.struck) return t < .1f;
            if (Cue(s, 0, t)) { Sfx.Play("thud", 1f, .9f); Sfx.Play("crack", .8f, 1f); Shake(.5f); }
            var at = new Vector3(s.x, .04f, 0f);
            Crack(s, s.x, .42f, t, 1f - Over(t, 1.2f, 1.7f));
            Smoke(s.seed, t, at, DustInk, 14, .30f, .55f, .16f, .7f, 0f, .6f);
            Flash(t, new Vector3(s.x, .25f, -.2f), GoldInk, 1.7f, .2f);
            Shock(t, s.x, 1.5f, GoldInk, .4f);
            Splinters(s.seed, t, at, GoldLight, 44, 2.2f, 2.6f, .55f, .03f);
            return t < 1.7f;
        }

        /// <summary>Meteorhammer: gold pours off both fists and the turning body, then light bursts out of the broken ground (crater: Meteor).</summary>
        bool DrawGoldMeteor(Special s, double now)
        {
            var v = views[s.by]; var b = sim.players[s.by];
            float hit = Sec(KombatSim.Moves["gMeteor"].slam[1]), t = Sec(now - s.at), size = s.boost ? 1.3f : 1f;
            if (s.live)
            {
                var hips = BonesOf(v).hips; var fist = v.figure.Hand ? v.figure.Hand.position : v.root.position; var other = v.figure.SpellHand ? v.figure.SpellHand.position : fist;
                s.body.Add(now, hips ? hips.position : v.root.position); s.limb.Add(now, (fist + other) / 2f); s.end = now;
                if (t < hit) s.to = new Vector3(v.root.position.x + b.face * .42f, .05f, 0f);
            }
            double end = double.IsNaN(s.end) ? s.at : s.end, lands = System.Math.Min(end, s.at + hit * 1000);
            Comet(s.body, now, s.at, lands, .30f * size, .13f, GoldInk, GoldWarm);
            Comet(s.limb, now, s.at, lands, .34f * size, .16f, GoldWarm, GoldLight);
            if (Cue(s, 0, t)) Sfx.Play("whoosh", .9f, .55f);
            if (s.live && t < hit)
            {
                float full = Smooth(t / (hit * .8f));
                brush.Spot(s.limb.At(now), (.5f + .9f * full) * size, (.5f + .9f * full) * size, GoldInk, .75f * full, EffectBrush.Form.Light);
                brush.Spot(s.limb.At(now) + Vector3.back * .05f, .45f * size * full, .45f * size * full, GoldLight, .9f * full, EffectBrush.Form.Light);
            }
            if (!s.live && Sec(end - s.at) < hit - .03f) return Sec(now - end) < TailFade / 1000f;
            float age = t - hit;
            if (age < 0f) return true;
            Flash(age, s.to + Vector3.up * .35f, GoldInk, 2.8f * size, .22f);
            Shock(age, s.to.x, 2.3f * size, GoldInk, .42f); Shock(age - .07f, s.to.x, 1.5f * size, GoldWarm, .4f);
            // Beams of light stand out of the cracks for a moment.
            for (int i = 0; i < 9; i++)
            {
                float u = (age - .02f * (i % 3)) / (.34f + .16f * Rnd(s.seed, i, 1));
                if (u < 0f || u >= 1f) continue;
                float lean = (i - 4) / 4f, tall = (.7f + .7f * Rnd(s.seed, i, 2)) * size * (Fx.Reduced ? .8f : Out(u * 3f)) * (1f - .45f * lean * lean);
                var foot = s.to + new Vector3(lean * .42f, 0f, -.06f + .1f * Rnd(s.seed, i, 3)); var along = new Vector3(lean * .55f, 1f, 0f).normalized;
                brush.Splinter(foot + along * (tall * .5f), along, tall * .5f, .055f * size * (1f - u), i % 2 == 0 ? GoldLight : GoldWarm, 1f - u * u);
            }
            Smoke(s.seed, age, s.to, DustInk, 16, .36f, .8f * size, .25f, .8f, 0f, .6f);
            Splinters(s.seed + 1, age, s.to + Vector3.up * .1f, GoldLight, 60, 3f * size, 3.4f, .7f, .034f);
            return age < .95f;
        }

        // ---- Schattenklan ------------------------------------------------------------------------------

        /// <summary>
        /// Sichelmond: a sickle as big as the figure turns over with it and bites into the ground; from there blades of shadow
        /// break out one after the other to both sides, as far as the second blow of the rules reaches.
        /// </summary>
        bool DrawMoon(Special s, double now)
        {
            var move = KombatSim.MoveOf("sMond", s.boost); var wave = move.hits[1];
            var v = views[s.by]; var b = sim.players[s.by]; bool calm = Fx.Reduced;
            float t = Sec(now - s.at), hit = Sec(move.slam[1]), from = Sec(wave.from), to = Sec(wave.to), size = s.boost ? 1.22f : 1f;
            if (s.live)
            {
                var hips = BonesOf(v).hips; s.body.Add(now, hips ? hips.position : v.root.position); s.end = now; s.face = t < hit ? b.face : s.face;
                if (t < hit) s.to = new Vector3(v.root.position.x + b.face * .35f, 0f, 0f);
            }
            double end = double.IsNaN(s.end) ? s.at : s.end; bool cut = !s.live && Sec(end - s.at) < hit - .03f;
            float gone = cut ? Sec(now - end) / .12f : (t - hit - .10f) / .22f;
            if (Cue(s, 0, t)) Sfx.Play("whoosh", 1f, .75f);
            if (gone < 1f)
            {
                // Belly up and behind at first, over the head, then down in front with the fists.
                float turn = calm ? 1f : Mathf.Pow(Mathf.Clamp01(t / hit), 1.25f), angle = Mathf.Lerp(195f, -48f, turn), grown = (.35f + .65f * Out(t / .14f)) * (1f - Smooth(gone)), r = 1.02f * size;
                var middle = t < hit ? s.body.At(now) + Vector3.up * .22f : new Vector3(s.to.x, r * .72f, 0f);
                if (t > hit - .10f && t < hit) middle = Vector3.Lerp(middle, new Vector3(s.to.x, r * .72f, 0f), Smooth((t - hit + .10f) / .10f));
                Moon(middle, angle, r, grown, s.face, t, turn);
            }
            Smoke(s.seed, t, s.from, ShadowMid, 10, .34f, .36f, .10f, .45f, .5f, .7f);
            if (cut) return gone < 1f;
            float age = t - hit;
            if (age < 0f) return true;
            var ground = s.to + Vector3.up * .06f;
            if (Cue(s, 1, age)) { Sfx.Play("crack", 1f, .7f); Sfx.Play("thud", .9f, .9f); Shake(.55f); }
            Crack(s, s.to.x, .40f * size, age, 1f - Over(age, .95f, 1.35f));
            Flash(age, ground + Vector3.up * .3f, Violet, 2.3f * size, .2f);
            Shock(age, s.to.x, 1.9f * size, Violet, .38f);
            Smoke(s.seed + 1, age, ground, ShadowInk, 14, .42f, .60f, .22f, .7f, 0f, .8f);
            Splinters(s.seed, age, ground, VioletLight, 36, 2.4f, 2.8f, .5f, .03f);
            if (Cue(s, 2, t - from + .06f)) { Sfx.Play("whoosh", .8f, 1.5f); Sfx.Play("sizzle", .5f, 1.2f); }
            float reach = (float)(wave.x + wave.r) - .12f, back = Over(t, to + .02f, to + .24f);
            for (int side = -1; side <= 1; side += 2) Blades(s, side, t, hit, to, reach, back);
            return age < 1.4f;
        }

        /// <summary>The big sickle: steel with a glowing edge, dark behind it, and the light its edge draws through the air.</summary>
        void Moon(Vector3 at, float degrees, float r, float grown, int face, float t, float turn)
        {
            if (grown <= .02f) return;
            var stand = Quaternion.Euler(0f, face > 0 ? 0f : 180f, 0f); float scale = r / .215f * grown;
            brush.Spot(at + Vector3.forward * .4f, 2.9f * r * grown, 2.9f * r * grown, Violet, .55f, EffectBrush.Form.Light);
            var blade = Matrix4x4.TRS(at + Vector3.forward * .16f, stand * Quaternion.AngleAxis(degrees, Vector3.forward), new Vector3(scale, scale, scale * .7f));
            steelParts.Add(crescent, blade); edgeParts.Add(crescentEdge, blade);
            if (Fx.Reduced) return;
            // Behind the edge: from its front tip back along the circle, as far as it has turned.
            const int rows = 40;
            float sweep = Mathf.Min(2.6f, turn * 4.2f);
            for (int layer = 0; layer < 3; layer++)
            {
                float ring = r * grown * (layer == 0 ? .97f : layer == 1 ? .86f : 1.04f);
                for (int i = 0; i < rows; i++)
                {
                    float k = i / (rows - 1f), a = (degrees + 35f) * Mathf.Deg2Rad + sweep * k;
                    brush.way[i] = at + stand * new Vector3(Mathf.Cos(a) * ring, Mathf.Sin(a) * ring, 0f) + Vector3.back * (.05f + .02f * layer);
                    brush.wide[i] = r * (layer == 0 ? .24f : layer == 1 ? .15f : .03f) * Mathf.Pow(1f - k, .7f) * Mathf.Min(1f, i / 4f) + .001f;
                    brush.cover[i] = Mathf.Pow(1f - k, 1.2f);
                }
                brush.Ribbon(rows, layer == 0 ? Violet : layer == 1 ? ShadowInk : VioletLight, layer == 1 ? .8f : .9f, layer == 0 ? .8f : .45f);
            }
        }

        /// <summary>Blades of shadow break out of the ground on one side, each a little later, taller and further out than the last, and sink again (`back` 0 to 1).</summary>
        void Blades(Special s, int side, float t, float hit, float to, float reach, float back)
        {
            const int n = 5, rows = 14;
            float late = t - hit - .03f, run = to - hit - .10f, front = reach * Mathf.Clamp01(late / run);
            if (late <= 0f || back >= 1f) return;
            // The seam it runs along.
            for (int layer = 0; layer < 3; layer++)
            {
                for (int i = 0; i < rows; i++)
                {
                    float k = i / (rows - 1f);
                    brush.way[i] = new Vector3(s.to.x + side * front * k, .012f + .004f * layer, .03f * Mathf.Sin(k * 23f + s.seed)); brush.face[i] = Vector3.up;
                    brush.wide[i] = (layer == 0 ? .20f : layer == 1 ? .10f : .028f) * Mathf.Min(1f, (1f - k) * 6f + .15f); brush.cover[i] = 1f;
                }
                brush.Ribbon(rows, layer == 0 ? Violet : layer == 1 ? ShadowInk : VioletLight, (1f - back) * (layer == 0 ? .8f : .95f), layer == 1 ? .25f : .7f, true);
            }
            for (int i = 0; i < n; i++)
            {
                float d = reach * (.26f + .70f * i / (n - 1f)), age = late - run * (d / reach) * .92f;
                if (age <= 0f) continue;
                float tall = (.42f + .38f * i / (n - 1f)) * (.92f + .16f * Rnd(s.seed, i, 1)), up = (Fx.Reduced ? 1f : Mathf.Min(1.12f, 1.2f * Out(age / .09f)) - .12f * Over(age, .09f, .16f)) * (1f - back);
                float x = s.to.x + side * d;
                // More than half in the ground, so one horn stands out of it like a claw that leans outwards.
                float r = tall * 1.08f, lean = 228f + 12f * (Rnd(s.seed, i, 3) - .5f);
                var blade = Matrix4x4.TRS(new Vector3(x + side * r * .42f, tall * (up - 1f) - .02f, -.05f + .16f * (Rnd(s.seed, i, 2) - .5f)), Quaternion.Euler(0f, side > 0 ? 0f : 180f, 0f) * Quaternion.AngleAxis(lean, Vector3.forward), new Vector3(r / .215f, r / .215f, 2.6f));
                steelParts.Add(crescent, blade); edgeParts.Add(crescentEdge, blade);
                brush.Spot(new Vector3(x, tall * .45f, .25f), 1.5f * tall, 2.1f * tall, Violet, .6f * up, EffectBrush.Form.Light);
                Smoke(s.seed + 5 + i + (side > 0 ? 10 : 0), age, new Vector3(x, .08f, 0f), i % 2 == 0 ? ShadowInk : ShadowMid, 5, .28f, .22f, .16f, .45f, 0f, .7f);
                Splinters(s.seed + 25 + i + (side > 0 ? 10 : 0), age, new Vector3(x, .05f, -.1f), VioletLight, 8, 1.1f, 2.4f, .35f, .024f, new Vector3(side * 1.2f, 0f, 0f));
            }
        }

        /// <summary>Schattenkette: the sickle whirls at the hand, shoots out on a chain of links, hooks the opponent and is hauled back.</summary>
        bool DrawChain(Special s, double now)
        {
            const float haul = .27f, home = .20f;
            var v = views[s.by]; var hand = v.figure.Hand ? v.figure.Hand.position : v.root.position + Vector3.up * .3f;
            bool calm = Fx.Reduced, cast = !double.IsNaN(s.cast);
            float t = Sec(now - s.at), shotAt = Sec(KombatSim.Moves["sKette"].shotAt), castAt = cast ? Sec(s.cast - s.at) : shotAt;
            // Hit out of the wind-up: chain and sickle are gone with it.
            if (!cast && !s.live) return false;
            if (Cue(s, 0, t - .03f)) Sfx.Play("whoosh", .45f, 2.1f);
            // When the shot is gone (hit, blocked, out of reach) the chain comes home; after a hit once the opponent is here.
            float gone = double.IsNaN(s.gone) ? -1f : Sec(now - s.gone), back = s.struck ? Sec(now - s.hit) - haul : gone;
            Vector3 tip, along = Vector3.right * s.face;
            Vector3 Whirl(float at)
            {
                float r = .36f * Over(at, .02f, .15f), a = 1.9f + 30f * (at - castAt);
                return hand + new Vector3(Mathf.Cos(a) * r * s.face, Mathf.Sin(a) * r, -.10f * s.face);
            }
            if (!cast) { tip = Whirl(t); if ((tip - hand).sqrMagnitude > 1e-6f) along = (tip - hand).normalized; }
            else
            {
                if (Cue(s, 5, t - castAt)) s.from = Whirl(castAt);
                if (gone < 0f) tip = Vector3.Lerp(s.from, s.foeAt, (t - castAt) / .05f);
                else
                {
                    var hooked = s.struck ? Chest(1 - s.by) + new Vector3(-s.face * .16f, .06f, 0f) : s.foeAt;
                    float u = back <= 0f ? 0f : Out(back / home);
                    tip = Vector3.Lerp(hooked, hand, u);
                    along = new Vector3(s.face, -.6f * u, 0f).normalized;
                }
            }
            if (back >= home + .9f) return false;
            if (back < home && !(calm && !cast))
            {
                float size = !cast ? Over(t, .03f, .12f) : back > 0f ? 1f - .8f * Over(back, 0f, home) : 1f;
                var flat = Vector3.ProjectOnPlane(Vector3.forward, along).normalized;
                var turn = Quaternion.LookRotation(flat, Vector3.Cross(flat, along));
                if (!calm && cast && gone < 0f) turn *= Quaternion.AngleAxis((t - castAt) * 2292f, Vector3.right);
                var blade = Matrix4x4.TRS(tip, turn, Vector3.one * size * (s.boost ? 1.45f : 1f));
                steelParts.Add(crescent, blade); edgeParts.Add(crescentEdge, blade);
                steelParts.Add(shaftPart, blade * Matrix4x4.TRS(new Vector3(.04f, 0f, 0f), Quaternion.Euler(0f, 0f, -90f), Vector3.one));
                steelParts.Add(eyePart, blade * Matrix4x4.TRS(new Vector3(-.085f, 0f, 0f), Quaternion.Euler(90f, 0f, 0f), Vector3.one));
                Chain(s, tip, hand, t, cast, gone, back, castAt, home);
            }
            // Smoke comes off the chain where it was thrown and hauled back.
            Smoke(s.seed, t - .05f, hand - new Vector3(s.face * .25f, .05f, 0f), ShadowMid, 6, .24f, .22f, .15f, .35f, 0f, .55f);
            if (!cast) return true;
            for (int i = 0; i < 6; i++)
                Smoke(s.seed + 10 + i, t - castAt - i * .02f, Vector3.Lerp(s.from, s.foeAt, i / 5f), i % 2 == 0 ? ShadowMid : ShadowInk, 4, .30f, .12f, .06f, .45f, 0f, .45f);
            if (!s.struck) return true;
            float hit = Sec(now - s.hit);
            if (Cue(s, 1, hit)) Sfx.Play("crack", .7f, 1.5f);
            if (Cue(s, 2, hit - .06f)) Sfx.Play("shove", .7f, .7f);
            var hook = s.to + new Vector3(-s.face * .16f, .32f, 0f);
            Flash(hit, hook + Vector3.back * .3f, Violet, 1.1f);
            Splinters(s.seed, hit, hook, VioletLight, 26, 2.4f, .4f, .35f, .026f, new Vector3(-1.2f * s.face, .2f, 0f));
            Smoke(s.seed + 20, hit - haul, Feet(1 - s.by), DustInk, 8, .26f, .35f, .10f, .45f, 0f, .6f);
            return true;
        }

        /// <summary>Links one behind the other from the blade to the hand, each turned a quarter against the last, in a dark glow.</summary>
        void Chain(Special s, Vector3 tip, Vector3 hand, float t, bool cast, float gone, float back, float castAt, float home)
        {
            const float pitch = .084f;
            const int rows = 48;
            bool calm = Fx.Reduced;
            // Snaking on its way, trembling once it is taut, slack on the way home.
            float swing = calm ? 0f : gone < 0f ? .10f * (1f - .75f * Over(t, castAt, castAt + .2f)) : back < 0f ? .022f * Mathf.Exp(-gone * 16f) : .07f * Over(back, 0f, home);
            float sag = back > 0f ? .22f * Over(back, 0f, home) : 0f;
            for (int i = 0; i < rows; i++)
            {
                float k = i / (rows - 1f), w = swing * Mathf.Sin(Mathf.PI * k);
                brush.way[i] = Vector3.Lerp(tip, hand, k) + new Vector3(0f, w * Mathf.Sin(k * 15f - t * 55f) - sag * Mathf.Sin(Mathf.PI * k), w * Mathf.Cos(k * 13f - t * 47f));
            }
            float lit = (cast ? 1f : .5f * Over(t, .03f, castAt)) * (back > 0f ? 1f - Over(back, 0f, home) : 1f);
            for (int layer = 0; layer < 2; layer++)
            {
                for (int i = 0; i < rows; i++)
                {
                    float k = i / (rows - 1f), wave = calm ? 1f : 1f + .35f * Mathf.Sin(k * 26f + t * 60f + layer * 2f);
                    brush.wide[i] = layer == 0 ? .15f * wave * (.55f + .45f * (1f - k)) : .09f * wave * (.6f + .4f * (1f - k));
                    brush.cover[i] = layer == 0 ? .34f * (1f - .5f * k) : .55f;
                }
                brush.Ribbon(rows, layer == 0 ? Violet : ShadowInk, lit, .9f);
            }
            float next = .10f + pitch / 2f, length = 0f; int number = 0;
            for (int i = 1; i < rows && number < 110; i++)
            {
                Vector3 a = brush.way[i - 1], b = brush.way[i]; float part = Vector3.Distance(a, b);
                while (part > 1e-6f && next <= length + part && number < 110)
                {
                    var turn = Quaternion.FromToRotation(Vector3.right, (a - b) / part) * Quaternion.AngleAxis(number % 2 == 0 ? 135f : 45f, Vector3.right);
                    steelParts.Add(linkPart, Matrix4x4.TRS(Vector3.Lerp(a, b, (next - length) / part), turn, new Vector3(1.62f, 1f, 1f)));
                    next += pitch; number++;
                }
                length += part;
            }
        }

        /// <summary>Schattenfontäne: a shadow runs along the floor, a sign opens under the opponent, then the pillar breaks out of it.</summary>
        bool DrawGeyser(Special s, double now)
        {
            const float fade = .30f, high = 2.75f;
            var shot = KombatSim.ShotOf("fontaene", s.boost);
            float t = Sec(now - s.at), hit = Sec(shot.arm), end = Sec(shot.life), x = s.x;
            bool calm = Fx.Reduced;
            // Swept away before it broke out (end of the round).
            if (!double.IsNaN(s.gone) && Sec(s.gone - s.at) < hit - .06f) return false;
            if (Cue(s, 0, t)) Sfx.Play("rumble", .6f, 1.7f);
            // The crack from the hand to the opponent.
            float dry = 1f - Over(t, hit - .02f, hit + .22f), start = s.from.x + s.face * .05f;
            int n = Mathf.Clamp(Mathf.RoundToInt(Mathf.Abs(x - start) / .14f), 4, 60), shown = calm ? n : Mathf.Clamp(Mathf.CeilToInt((t + .02f) / .07f * n), 1, n);
            if (dry > 0f)
                for (int layer = 0; layer < 2; layer++)
                {
                    for (int i = 0; i <= shown; i++)
                    {
                        float jag = i > 0 && i < n ? (Rnd(s.seed, i, 1) - .5f) * .16f : 0f;
                        brush.way[i] = new Vector3(Mathf.Lerp(start, x, (float)i / n), .012f + .004f * layer, jag);
                        brush.face[i] = Vector3.up;
                        brush.wide[i] = (.055f + .035f * Rnd(s.seed, i, 2)) * (layer == 0 ? 1.9f : 1f);
                        brush.cover[i] = 1f;
                    }
                    brush.Ribbon(shown + 1, layer == 0 ? Violet : ShadowInk, dry * (layer == 0 ? .85f : .95f), layer == 0 ? .5f : .12f, true);
                }
            float shut = 1f - Over(t, end + .10f, end + fade + .15f), open = calm ? 1f : Out((t - .03f) / .16f);
            if (t >= .03f && shut > 0f) Pool(s.x, t, open, shut, hit);
            if (t >= hit) Crack(s, x, .36f, t - hit, 1f - Over(t, end + .5f, end + 1f));
            var ground = new Vector3(x, .12f, 0f);
            float off = Mathf.Clamp01((t - end) / fade);
            if (t >= hit && off < 1f) Pillar(s, t - hit, off, high);
            if (Cue(s, 1, t - hit)) { Sfx.Play("splash", .9f, .6f); Sfx.Play("whoosh", .9f, .7f); Sfx.Play("rumble", .8f, 1f); Shake(.6f); }
            Shock(t - hit, x, 1.35f, Violet, .36f);
            if (!calm) Smoke(s.seed, t + .06f, new Vector3(s.from.x, .10f, s.from.z), ShadowMid, 8, .24f, .28f, .12f, .45f);
            Smoke(s.seed + 1, t - hit - .02f, ground, ShadowInk, 18, .44f, .75f, .35f, .85f);
            Smoke(s.seed + 2, t - end + .02f, new Vector3(x, 1.5f, 0f), ShadowMid, 16, .60f, .34f, .55f, .6f, 2.1f, .65f);
            Flash(t - hit, new Vector3(x, .35f, -.4f), Violet, 2f, .2f);
            Splinters(s.seed, t - hit, ground, VioletLight, 34, 1.7f, 4.6f, .7f, .028f);
            return t < end + 1.05f;
        }

        /// <summary>A dark pool with a turning whirl, flames of shadow licking out of it until `hit`.</summary>
        void Pool(float x, float t, float open, float shut, float hit, float size = 1f)
        {
            if (t < 0f || shut <= 0f) return;
            bool calm = Fx.Reduced;
            float r = .62f * size * Mathf.Max(.01f, open * (1f + (calm || t >= hit ? 0f : .05f * Mathf.Sin(t * 40f)))), turn = calm ? 0f : t * 9f;
            Vector3 On(float a, float k, float y) => new(x + Mathf.Cos(a) * r * k, y, Mathf.Sin(a) * r * k);
            var at = new Vector3(x, .018f, 0f);
            brush.Ring(at, Vector3.right * r, Vector3.forward * r, 0f, ShadowInk, .97f * shut, .12f);
            for (int layer = 0; layer < 2; layer++)
            {
                for (int arm = 0; arm < 5; arm++)
                {
                    const int rows = 14;
                    for (int i = 0; i < rows; i++)
                    {
                        float k = i / (rows - 1f);
                        brush.way[i] = On(arm / 5f * Mathf.PI * 2f + k * 3.4f - turn, .11f + .69f * k, .021f + .002f * layer);
                        brush.face[i] = Vector3.up; brush.wide[i] = (layer == 0 ? .034f : .013f) * open; brush.cover[i] = 1f;
                    }
                    brush.Ribbon(rows, layer == 0 ? VioletDeep : Violet, shut * (layer == 0 ? .6f : .95f), .5f, true);
                }
                float edge = layer == 0 ? .90f : .85f;
                brush.Ring(at + Vector3.up * (.004f + .002f * layer), Vector3.right * r * edge, Vector3.forward * r * edge, layer == 0 ? .86f : .95f, layer == 0 ? Violet : VioletLight, shut * (layer == 0 ? .6f : .95f), .5f);
            }
            if (t > hit + .06f) return;
            for (int i = 0; i < 16; i++)
            {
                float a = i / 16f * Mathf.PI * 2f + (calm ? 0f : t * 1.6f), tall = (.14f + .30f * Over(t, 0f, hit) * (.6f + .4f * Mathf.Sin(i * 2.4f + (calm ? 0f : t * 31f)))) * open;
                Vector3 foot = On(a, .76f, .02f), up = new Vector3(Mathf.Cos(a) * .3f, 1f, Mathf.Sin(a) * .3f) * tall;
                for (int layer = 0; layer < 2; layer++)
                {
                    for (int k = 0; k < 4; k++) { brush.way[k] = foot + up * (k / 3f * (layer == 0 ? 1.12f : 1f)) + Vector3.back * (.01f * layer); brush.wide[k] = (layer == 0 ? .075f : .055f) * (1f - k / 3f); brush.cover[k] = 1f; }
                    brush.Ribbon(4, layer == 0 ? Violet : ShadowMid, shut * (layer == 0 ? .7f : .95f), layer == 0 ? .6f : .1f);
                }
            }
        }

        static float Waist(float s) => (.30f + .26f * Mathf.Pow(1f - s, 5f) + .06f * s * s + .02f * Mathf.Sin(s * 19f)) * (1f - .55f * Mathf.Pow(s, 9f));

        /// <summary>A dark core, three sheaths of wisps turning against each other, ribbons around it and tongues where it falls apart on top.</summary>
        void Pillar(Special s, float t, float off, float high)
        {
            bool calm = Fx.Reduced;
            float up = high * (calm ? 1f : Out(t / .09f)), wide = (calm ? 1f : 1.35f - .35f * Out(t / .16f)) * (1f - .55f * Out(off));
            Vector3 On(float a, float r, float y) => new(s.x + Mathf.Cos(a) * r * wide, y, Mathf.Sin(a) * r * wide);
            // The half of the core that is seen, dissolving upwards.
            const int rows = 12, sides = 12;
            float dark = .95f * Mathf.Pow(1f - off, 1.6f);
            for (int i = 0; i < rows; i++)
            {
                float k0 = (float)i / rows, k1 = (i + 1f) / rows, r0 = .88f * Waist(k0), r1 = .88f * Waist(k1), a0 = dark * (1f - Over(k0, .66f, 1f)), a1 = dark * (1f - Over(k1, .66f, 1f));
                for (int j = 0; j < sides; j++)
                {
                    float w0 = Mathf.PI * (1f + (float)j / sides), w1 = Mathf.PI * (1f + (j + 1f) / sides);
                    brush.Patch(On(w0, r0, k0 * up), On(w1, r0, k0 * up), On(w0, r1, k1 * up), On(w1, r1, k1 * up), ShadowInk, a0, a1);
                }
            }
            Sheath(1, 52, 1.06f, Violet, .9f, 1.9f, 4.2f);
            Sheath(2, 34, 1.26f, ShadowInk, .85f, -1.3f, 3f);
            Sheath(3, 22, 1.38f, VioletLight, .6f, 2.6f, 5.5f);
            void Sheath(int layer, int wisps, float k, Color color, float cover, float spin, float rise)
            {
                for (int i = 0; i < wisps; i++)
                {
                    float around = Rnd(72 + layer, i, 1) * Mathf.PI * 2f - (calm ? 0f : t * spin * Mathf.PI), low = Mathf.Repeat(Rnd(72 + layer, i, 2) * 1.5f + (calm ? 0f : t * rise / 1.4f), 1.5f) - .4f;
                    float turn = (.85f + 1.45f * Rnd(72 + layer, i, 3)), tall = .17f + .28f * Rnd(72 + layer, i, 3), half = (.012f + .045f * Rnd(72 + layer, i, 4)) * (layer == 3 ? .55f : 1f);
                    if (low > 1f || low + tall < 0f) continue;
                    for (int j = 0; j < 9; j++)
                    {
                        float u = j / 8f, y = low + tall * u, h = Mathf.Clamp01(y), a = around + turn * u;
                        brush.way[j] = On(a, k * Waist(h), h * up);
                        brush.face[j] = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a));
                        brush.wide[j] = half * Mathf.Sqrt(Mathf.Sin(Mathf.PI * Mathf.Clamp(u, .02f, .98f)));
                        brush.cover[j] = y < 0f || y > 1f ? 0f : 1f - Over(y, .66f, 1f);
                    }
                    brush.Ribbon(9, color, cover * Mathf.Pow(1f - off, .8f), .85f, true);
                }
            }
            for (int i = 0; i < 7; i++)
            {
                float a0 = i / 7f * Mathf.PI * 2f, r0 = .34f + .10f * Rnd(75, i, 1), top = 1f + .22f * Rnd(75, i, 2), wind = (i % 2 == 0 ? -1f : 1f) * (3.2f + 1.4f * Rnd(75, i, 3));
                for (int j = 0; j < 26; j++)
                {
                    float k = j / 25f, a = a0 + k * wind + (calm ? 0f : t * 9f * Mathf.Sign(wind)), r = (r0 + .16f * Mathf.Pow(1f - k, 3f) + .10f * k) * (1f + .5f * off);
                    brush.way[j] = On(a, r, k * top * up);
                    brush.wide[j] = .042f * Mathf.Pow(Mathf.Sin(Mathf.PI * Mathf.Min(1f, k * 1.04f + .02f)), .6f) * (1f - .4f * k);
                    brush.cover[j] = 1f - k * k * k * k;
                }
                brush.Ribbon(26, i % 2 == 0 ? ShadowInk : Violet, .92f * (1f - off), .25f);
            }
            for (int i = 0; i < 11; i++)
            {
                float a = i / 11f * Mathf.PI * 2f + .4f * Rnd(76, i, 1) + (calm ? 0f : t * 4f), far = .22f + .30f * Rnd(76, i, 2), tall = .34f + .36f * Rnd(76, i, 3);
                for (int j = 0; j < 14; j++)
                {
                    float k = j / 13f;
                    brush.way[j] = On(a, .20f + far * k * k, up * .93f + tall * (k - .55f * k * k) * 1.6f);
                    brush.wide[j] = .058f * Mathf.Pow(1f - k, .8f) * wide + .003f;
                    brush.cover[j] = Mathf.Min(1f, k * 5f) * (1f - k * k);
                }
                brush.Ribbon(14, i % 2 == 0 ? Violet : ShadowInk, .9f * (1f - off), .25f);
            }
        }

        /// <summary>Schattensprung: sinks into itself, is gone in smoke, comes down out of a second cloud with a shadow behind the heel.</summary>
        bool DrawPort(Special s, double now)
        {
            var b = sim.players[s.by]; var v = views[s.by];
            float t = Sec(now - s.at), port = Sec(KombatSim.Moves["sPort"].port), away = port - .05f, back = port + .017f;
            if (t < away) s.from = v.root.position;
            // Hit out of the start: nobody vanishes.
            if (!s.live && double.IsNaN(s.cast)) return false;
            if (double.IsNaN(s.cast) && b.act == "sPort" && b.fired) { s.cast = s.at + port * 1000; s.to = W(b.x, b.y + Half); }
            Shade(t - away + .05f, s.from, false);
            HaloRing(t - away, s.from);
            Smoke(s.seed, t - away + .04f, s.from, ShadowInk, 22, .72f, .42f, .25f, .6f, 1.2f, .8f);
            Smoke(s.seed + 1, t - away, s.from, VioletDeep, 6, .30f, .45f, .45f, .4f, 1.2f, .5f);
            Splinters(s.seed, t - away, s.from, VioletLight, 22, 1.8f, .5f, .4f, .024f);
            if (double.IsNaN(s.cast)) return true;
            Shade(t - back + .045f, s.to, true);
            HaloRing(t - back + .02f, s.to);
            Smoke(s.seed + 2, t - back + .045f, s.to, ShadowInk, 20, .70f, .45f, -.10f, .55f, 1.1f, .8f);
            Splinters(s.seed + 3, t - back + .02f, s.to, VioletLight, 22, 2f, 0f, .4f, .024f);
            double from = s.at + back * 1000;
            if (double.IsNaN(s.end) || now < s.end + TailFade)
            {
                if (now > from)
                {
                    var bones = BonesOf(v);
                    if (bones.right) s.body.Add(now, bones.right.position);
                    if (bones.left) s.limb.Add(now, bones.left.position);
                }
                bool lands = b.stun == "" && b.ground;
                if (double.IsNaN(s.end) && (lands || !s.live)) { s.end = now; s.struck = lands; s.x = v.root.position.x; }
            }
            double end = double.IsNaN(s.end) ? now : s.end;
            Comet(s.body, now, from, end, .20f, .13f, VioletDeep, VioletLight);
            Comet(s.limb, now, from, end, .11f, .13f, VioletDeep, VioletLight);
            if (double.IsNaN(s.end)) return true;
            float down = Sec(now - s.end);
            if (s.struck)
            {
                if (Cue(s, 0, down)) Sfx.Play("land", .8f, .9f);
                Smoke(s.seed + 4, down, new Vector3(s.x, .08f, 0f), ShadowMid, 12, .32f, .55f, .12f, .5f, 0f, .75f);
                Shock(down, s.x, .9f, Violet, .28f);
            }
            return down < .7f || t < 1f;
        }

        /// <summary>What stays for a blink: the shadow of the figure, drawn together to a line or opening out of one.</summary>
        void Shade(float age, Vector3 at, bool opening)
        {
            float u = age / .16f;
            if (u < 0f || u >= 1f) return;
            bool calm = Fx.Reduced;
            float k = opening ? Out(u * 2f) : 1f - Out(u) * .9f, w = calm ? 1f : Mathf.Max(.06f, k), h = calm ? 1f : opening ? .7f + .3f * k : 1f + .5f * Out(u), a = Mathf.Min(1f, (1f - u) * 2.2f);
            brush.Spot(at, 1.44f * w, 2.6f * h, Violet, a * .8f, EffectBrush.Form.Cloud, 0f, 3f);
            brush.Spot(at + Vector3.back * .02f, 1.15f * w, 2.1f * h, ShadowInk, a, EffectBrush.Form.Cloud, 0f, 3f);
            brush.Spot(at + Vector3.back * .04f, .92f * w, 1.7f * h, ShadowInk, a, EffectBrush.Form.Cloud, 0f, 7f);
        }

        void HaloRing(float age, Vector3 at)
        {
            float u = age / .26f;
            if (Fx.Reduced || u < 0f || u >= 1f) return;
            float r = .25f + .75f * Out(u);
            brush.Ring(at, Vector3.right * r, Vector3.forward * r, .94f, Violet, .9f * (1f - u), .4f);
        }

        // Bones by figure, looked up anew when the model was swapped.
        readonly System.Collections.Generic.Dictionary<Figure, (Transform hips, Transform right, Transform left)> bonesOf = new();
        (Transform hips, Transform right, Transform left) BonesOf(View v)
        {
            if (bonesOf.TryGetValue(v.figure, out var known) && known.hips) return known;
            var bones = v.figure.GetComponentsInChildren<Transform>(true);
            return bonesOf[v.figure] = (FindBone(bones, HipsNames), FindBone(bones, FootRNames), FindBone(bones, FootLNames));
        }

        /// <summary>Vorstoß and Ausweichschritt: dust from the foot that pushes off, streaks behind the body, dust where it brakes.</summary>
        bool DrawStep(Special s, double now)
        {
            var v = views[s.by]; float t = Sec(now - s.at), x = v.root.position.x;
            if (s.live) s.x = x;
            if (t < .10f) s.to = new Vector3(s.x, .06f, 0f);
            var push = new Vector3(s.from.x - s.face * .22f, .07f, 0f);
            Smoke(s.seed, t - .02f, push, DustInk, 14, .30f, .32f, .20f, .55f, 0f, .8f);
            Smoke(s.seed + 1, t - .10f, s.to, DustInk, 7, .20f, .16f, .10f, .45f, 0f, .6f);
            if (t >= .14f && double.IsNaN(s.end)) { s.end = now; s.y = s.x; }
            if (!double.IsNaN(s.end)) Smoke(s.seed + 2, Sec(now - s.end), new Vector3(s.y + s.face * .15f, .06f, 0f), DustInk, 9, .22f, .22f, .10f, .45f, 0f, .65f);
            if (!Fx.Reduced)
                for (int i = 0; i < 7; i++)
                {
                    // Air that is torn along.
                    float u = (t - .03f - .02f * Rnd(94, i, 1)) / .24f;
                    if (u <= 0f || u >= 1f) continue;
                    float head = x - s.face * .22f, tail = Mathf.Min(Mathf.Abs(x - s.from.x), .45f + .5f * Rnd(94, i, 2));
                    for (int k = 0; k < 6; k++)
                    {
                        brush.way[k] = new Vector3(head - s.face * tail * k / 5f, .25f + 1.25f * i / 6f, (Rnd(94, i, 3) - .5f) * .5f);
                        brush.wide[k] = .011f * (1f - k / 5f) + .001f; brush.cover[k] = 1f - k / 5f;
                    }
                    brush.Ribbon(6, AirInk, .6f * Mathf.Sin(Mathf.PI * u), .3f);
                }
            return t < .75f;
        }
    }
}

using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The looks of the six special attacks both factions had from the start. The Goldene Garde throws a struck coin,
    /// raises a sun of gold and carries a crown of light up on its fist; the Schattenklan throws a star of sickles, slides
    /// behind a bow of shadow and walks through the floor. Parts and what runs when: KombatGame.Specials.cs.
    /// Lengths in metres, ages in seconds since the moment named in each method.
    /// </summary>
    public partial class KombatGame
    {
        Vector3 HandOf(int index, bool left = false)
        {
            var hand = left ? views[index].figure.SpellHand : views[index].figure.Hand;
            return hand ? hand.position : views[index].root.position + Vector3.up * .3f;
        }

        // ---- parts ------------------------------------------------------------------------------------

        /// <summary>The crown of the Garde as a flat plate with thickness, about 2 wide and 1.6 high.</summary>
        static SolidBrush.Part CrownPlate()
        {
            var rim = new[] { new Vector2(-.9f, -.7f), new Vector2(.9f, -.7f), new Vector2(1.08f, .55f), new Vector2(.5f, .02f), new Vector2(0f, .9f), new Vector2(-.5f, .02f), new Vector2(-1.08f, .55f) };
            var mid = new Vector3(0f, -.35f, 0f);
            var v = new System.Collections.Generic.List<Vector3>(); var t = new System.Collections.Generic.List<int>();
            void Tri(Vector3 a, Vector3 b, Vector3 c) { t.Add(v.Count); v.Add(a); t.Add(v.Count); v.Add(b); t.Add(v.Count); v.Add(c); }
            Vector3 near = Vector3.back * .5f, far = Vector3.forward * .5f;
            for (int i = 0; i < rim.Length; i++)
            {
                Vector3 a = rim[i], b = rim[(i + 1) % rim.Length];
                Tri(mid + near, b + near, a + near); Tri(mid + far, a + far, b + far);
                Tri(a + near, b + near, a + far); Tri(b + near, b + far, a + far);
            }
            var m = new Mesh { name = "Krone", vertices = v.ToArray(), triangles = t.ToArray() };
            m.RecalculateNormals();
            return new SolidBrush.Part(m);
        }

        /// <summary>Light that streams into the hand while an attack is wound up.</summary>
        void Gather(int seed, float t, float end, Vector3 to, Color outer, Color inner, float reach = 1f)
        {
            float full = Over(t, 0f, end);
            brush.Spot(to + Vector3.forward * .05f, .3f + .5f * full, .3f + .5f * full, outer, .8f * full, EffectBrush.Form.Light);
            if (Fx.Reduced) return;
            for (int i = 0; i < 11; i++)
            {
                float start = .5f * end * Rnd(seed, i, 1), u = (t - start) / (end * .95f - start);
                if (u <= 0f || u >= 1f) continue;
                float a = (i + Rnd(seed, i, 2)) / 11f * Mathf.PI * 2f, far = reach * (.55f + .45f * Rnd(seed, i, 3));
                for (int j = 0; j < 7; j++)
                {
                    float k = j / 6f, w = Mathf.Max(0f, u - .30f * k), r = far * (1f - w * w), c = a + 2.4f * w;
                    brush.way[j] = to + new Vector3(Mathf.Cos(c) * r, Mathf.Sin(c) * r * .85f, -.06f);
                    brush.wide[j] = .024f * (1f - k) + .002f; brush.cover[j] = 1f - k;
                }
                brush.Ribbon(7, i % 3 == 0 ? inner : outer, Mathf.Min(1f, u * 4f), .5f);
            }
        }

        /// <summary>Little coins thrown out of a box around a place: they tumble, fall and shrink.</summary>
        void Coins(int seed, float age, Vector3 at, Vector3 box, int count, float speed, float up, float life, float size, Vector3 along = default)
        {
            if (Fx.Reduced || age < 0f || age > life * 1.2f) return;
            for (int i = 0; i < count; i++)
            {
                float u = age / (life * (.55f + .6f * Rnd(seed, i, 11)));
                if (u >= 1f) continue;
                var v = Fling(seed, i, speed, up) + along * (.4f + Rnd(seed, i, 19));
                float k = size * (.5f + .9f * Rnd(seed, i, 12)) * (1f - u * u * u);
                var p = at + Vector3.Scale(box, new Vector3(Rnd(seed, i, 13) - .5f, Rnd(seed, i, 14) - .5f, Rnd(seed, i, 15) - .5f)) + v * (age * (1f - .35f * u)) + Vector3.down * (5.4f * age * age);
                p.y = Mathf.Max(k, p.y);
                var axis = new Vector3(Rnd(seed, i, 16) - .5f, Rnd(seed, i, 17) - .5f, .2f).normalized;
                goldParts.Add(coinPart, Matrix4x4.TRS(p, Quaternion.AngleAxis((8f + 14f * Rnd(seed, i, 18)) * age * Mathf.Rad2Deg, axis), Vector3.one * k));
            }
        }

        /// <summary>Stripes of light that shoot out of the ground around a place and fade upwards; `u` runs from 0 to 1.</summary>
        void Rays(float x, float u, float wide, float high, float strength)
        {
            if (u < 0f || u >= 1f) return;
            float cover = strength * Mathf.Min(1f, u * 8f) * Mathf.Pow(1f - u, 1.2f), k = 1f - .35f * u;
            for (int i = 0; i < 40; i++)
            {
                float a = Rnd(12, i, 1) * Mathf.PI * 2f, w = (.05f + .30f * Rnd(12, i, 2)) / 2f, tall = high * (.35f + .65f * Rnd(12, i, 3));
                Vector3 On(float c, float r) => new(x + Mathf.Cos(c) * r * k, 0f, Mathf.Sin(c) * r * k);
                brush.Patch(On(a - w, wide), On(a + w, wide), On(a - w, wide * .87f) + Vector3.up * tall, On(a + w, wide * .87f) + Vector3.up * tall, i % 3 == 0 ? GoldLight : GoldWarm, cover, 0f);
            }
        }

        /// <summary>A cut of light seen from the side: a lens along a bow, bright inside.</summary>
        void Cut(Vector3 at, float degrees, float half, float bend, float wide, Color outer, Color inner, float cover)
        {
            const int rows = 18;
            if (cover <= .003f) return;
            float a = degrees * Mathf.Deg2Rad;
            Vector3 along = new(Mathf.Cos(a), Mathf.Sin(a), 0f), side = new(-along.y, along.x, 0f);
            for (int layer = 0; layer < 2; layer++)
            {
                for (int i = 0; i < rows; i++)
                {
                    float k = i / (rows - 1f) * 2f - 1f, lens = 1f - k * k;
                    brush.way[i] = at + along * (half * k) + side * (bend * lens) + Vector3.back * (.02f * layer);
                    brush.wide[i] = wide * lens * (layer == 0 ? 1f : .42f) + .001f; brush.cover[i] = Mathf.Min(1f, lens * 2.5f);
                }
                brush.Ribbon(rows, layer == 0 ? outer : inner, cover, layer == 0 ? .8f : .4f);
            }
        }

        /// <summary>A line of light with a width on a surface.</summary>
        void Stroke(Vector3 a, Vector3 b, Vector3 normal, float width, Color c, float cover)
        {
            var side = Vector3.Cross(b - a, normal).normalized * width;
            brush.Patch(a - side, a + side, b - side, b + side, c, cover, cover);
        }

        /// <summary>Where a shot ended: at the body it hit, else where it was seen last.</summary>
        static Vector3 ShotEnd(Special s) => new(s.struck ? s.to.x - s.face * .24f : s.x, s.y, -.12f);

        /// <summary>Out of the hand onto the straight way of the shot.</summary>
        static Vector3 ShotNow(Special s, float fly) => Vector3.Lerp(s.from, new Vector3(s.x, s.y, 0f), fly / .06f);

        // ---- Goldene Garde -----------------------------------------------------------------------------

        /// <summary>Goldtaler: light runs together in the hand and becomes a heavy struck coin; it flies tumbling, sheds small ones and bursts into a shower of them.</summary>
        bool DrawTaler(Special s, double now)
        {
            bool cast = !double.IsNaN(s.cast);
            float t = Sec(now - s.at), shotAt = Sec(KombatSim.Moves["gTaler"].shotAt), size = s.boost ? 1.4f : 1f;
            var hand = HandOf(s.by);
            if (!cast)
            {
                if (!s.live) return false;
                if (Cue(s, 0, t - .04f)) Sfx.Play("chime", .35f, 1.9f);
                Gather(s.seed, t, shotAt, hand, GoldInk, GoldLight);
                Taler(hand + new Vector3(s.face * .06f, .10f, -.05f), t, size * Out((t - .07f) / .13f));
                return true;
            }
            float fly = Sec(now - s.cast);
            if (Cue(s, 5, fly)) { s.from = hand; Sfx.Play("chime", .5f, 1.3f); }
            Flash(fly, s.from, GoldInk, 1.1f * size);
            double end = double.IsNaN(s.gone) ? now : s.gone;
            float left = double.IsNaN(s.gone) ? -1f : Sec(now - s.gone), speed = (float)KombatSim.ShotOf("taler", s.boost).speed * s.face;
            var at = left < 0f ? ShotNow(s, fly) : ShotEnd(s);
            // The last piece of the way too: the tail runs into the hit.
            if (left < 0f || Cue(s, 2, left)) s.body.Add(now, at);
            if (left < 0f) Taler(at, t, size);
            Comet(s.body, now, s.cast, end, .25f * size, s.boost ? .20f : .14f, GoldInk, GoldWarm);
            // Small change falls off it on its way.
            const float every = .05f, life = .5f;
            float flown = Mathf.Min(fly, Sec(end - s.cast));
            for (int i = Mathf.Max(1, Mathf.FloorToInt((fly - life) / every)); i * every < flown; i++)
                Coins(s.seed + i, fly - i * every, new Vector3(s.x + speed * (i * every - s.flown), s.y, 0f), Vector3.one * .12f, s.boost ? 2 : 1, .5f, .9f, life, .042f, Vector3.right * (speed * .12f));
            if (left < 0f) return true;
            var spot = at;
            if (Cue(s, 1, left)) { Sfx.Play("chime", s.struck ? .8f : .5f, 1.1f); Sfx.Play("break", s.struck ? .5f : .3f, 1.7f); if (s.boost && s.struck) Shake(.35f); }
            Flash(left, spot, GoldInk, (s.struck ? 1.7f : 1.1f) * size, .2f);
            float u = left / .24f;
            if (u < 1f) { float r = (Fx.Reduced ? .4f : .15f + .60f * Out(u)) * size; brush.Ring(spot + Vector3.back * .2f, Vector3.right * r, Vector3.up * r, .84f, GoldLight, .85f * Mathf.Pow(1f - u, 1.4f), .5f); }
            if (s.boost) Shock(left, spot.x, 1.3f, GoldInk);
            Coins(s.seed + 90, left, spot, Vector3.one * .2f, s.struck ? s.boost ? 46 : 26 : 12, 2.1f * size, 1.3f, .7f, .055f, new Vector3(-s.face * .7f, .3f, 0f));
            Splinters(s.seed, left, spot, GoldLight, s.struck ? 34 : 16, 2.8f * size, .6f, .42f, .028f);
            return left < .85f;
        }

        /// <summary>The struck coin with the crown of the Garde on both sides; it flashes whenever a side turns to the eye.</summary>
        void Taler(Vector3 at, float t, float size)
        {
            if (size <= .01f) return;
            bool calm = Fx.Reduced;
            float angle = calm ? 25f : t * 1150f;
            var turn = Quaternion.Euler(0f, 0f, -14f) * Quaternion.Euler(0f, angle, 0f);
            var flat = Matrix4x4.TRS(at, turn * Quaternion.Euler(90f, 0f, 0f), new Vector3(1.5f, 2f, 1.5f) * size);
            brush.Spot(at + Vector3.forward * .12f, 1.05f * size, 1.05f * size, GoldInk, .7f, EffectBrush.Form.Light);
            goldParts.Add(disc, flat); goldParts.Add(rim, flat);
            bronzeParts.Add(crownPlate, Matrix4x4.TRS(at, turn, new Vector3(.115f, .115f, .085f) * size));
            float shine = calm ? 0f : Mathf.Clamp01((Mathf.Abs(Mathf.Cos(angle * Mathf.Deg2Rad)) - .72f) / .28f);
            if (shine <= 0f) return;
            var glint = at + new Vector3(-.10f, .13f, -.16f) * size;
            brush.Splinter(glint, Vector3.right, .30f * shine * size, .022f * size, GoldLight, 1f);
            brush.Splinter(glint, Vector3.up, .36f * shine * size, .022f * size, GoldLight, 1f);
        }

        /// <summary>
        /// Goldschild: a sun of gold opens in front of the body. It is full and bright exactly as long as it catches a hit
        /// in the rules; before and after it is only a hint. A caught hit bursts it towards the attacker.
        /// </summary>
        bool DrawShield(Special s, double now)
        {
            const float close = .20f;
            var b = sim.players[s.by]; bool calm = Fx.Reduced;
            float t = Sec(now - s.at), from = Sec(s.boost ? KombatSim.BoostParryFrom : KombatSim.ParryFrom), to = Sec(s.boost ? KombatSim.BoostParryTo : KombatSim.ParryTo);
            if (double.IsNaN(s.end))
            {
                s.to = views[s.by].root.position + new Vector3(s.face * .50f, .16f, -.14f);
                if (b.act == "gKonter") { s.end = now; s.struck = true; }
                else if (!s.live || t >= to) s.end = now;
            }
            float off = double.IsNaN(s.end) ? -1f : Sec(now - s.end), size = s.boost ? .84f : .68f;
            var look = Quaternion.LookRotation(new Vector3(s.face, 0f, -.95f).normalized);
            if (Cue(s, 0, t - from + .03f)) { Sfx.Play("chime", .6f, .75f); Sfx.Play("click", .5f, .5f); }
            if (off < 0f || (calm || !s.struck) && off < close)
            {
                float on = Over(t, from - .02f, from + .03f), pop = calm ? 0f : .12f * Mathf.Sin(Mathf.Clamp01((t - from) / .14f) * Mathf.PI);
                float r = size * ((calm ? 1f : .35f + .65f * Out(t / Mathf.Max(.02f, from))) + pop + (off > 0f && !calm ? .22f * Out(off / close) : 0f));
                Sun(s.to, look, r, t, (.35f + .65f * on) * (off > 0f ? 1f - off / close : 1f), s.boost, off <= 0f);
            }
            if (off < 0f) return true;
            if (!s.struck) { Splinters(s.seed, off, s.to, GoldLight, 14, .9f, .2f, .35f, .02f); return off < .45f; }
            var spot = s.to + new Vector3(s.face * .1f, 0f, -.1f);
            if (Cue(s, 1, off)) { Sfx.Play("break", .7f, 1.2f); Sfx.Play("chime", .8f, 1.5f); Shake(s.boost ? .55f : .4f); }
            Flash(off, spot, GoldInk, s.boost ? 2f : 1.6f, .18f);
            for (int i = 0; i < 2 && !calm; i++)
            {
                float u = (off - .05f * i) / .30f;
                if (u <= 0f || u >= 1f) continue;
                float r = size * (.8f + 1.1f * Out(u));
                brush.Ring(spot + Vector3.right * (s.face * .5f * u), look * Vector3.right * r, Vector3.up * r, .86f, i == 0 ? GoldLight : GoldInk, .75f * Mathf.Pow(1f - u, 1.6f), .5f);
            }
            // The plates of the shield fly at the attacker.
            for (int i = 0; i < 22 && !calm; i++)
            {
                float u = off / (.42f * (.6f + .6f * Rnd(s.seed, i, 1)));
                if (u >= 1f) continue;
                float a = (i + Rnd(s.seed, i, 2)) / 22f * Mathf.PI * 2f, far = size * (.35f + .6f * Rnd(s.seed, i, 3)), k = .10f * (.6f + .8f * Rnd(s.seed, i, 4)) * (1f - u * u);
                var way = look * new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0f);
                var p = s.to + way * far + (way * (1.1f + 1.5f * Rnd(s.seed, i, 5)) + Vector3.right * (s.face * (1.4f + 2.2f * Rnd(s.seed, i, 6)))) * (off * (1f - .35f * u)) + Vector3.down * (2.6f * off * off);
                var q = look * Quaternion.AngleAxis((500f + 700f * Rnd(s.seed, i, 7)) * off, new Vector3(Rnd(s.seed, i, 8) - .5f, Rnd(s.seed, i, 9) - .5f, .3f).normalized);
                Vector3 x = q * Vector3.right * k, y = q * Vector3.up * k * 1.3f;
                brush.Patch(p - x - y, p + x - y * .4f, p - x * .5f + y, p + x * .8f + y * .7f, i % 3 == 0 ? GoldLight : GoldWarm, 1f - u * u, .8f * (1f - u * u));
            }
            Splinters(s.seed, off, spot, GoldLight, s.boost ? 60 : 40, 2.8f, .5f, .45f, .03f, new Vector3(s.face * 2.2f, .2f, 0f));
            return off < .65f;
        }

        /// <summary>The shield itself: two rims with signs running between them, rays around the crown of the Garde.</summary>
        void Sun(Vector3 at, Quaternion look, float r, float t, float cover, bool boost, bool whole)
        {
            bool calm = Fx.Reduced;
            Vector3 x = look * Vector3.right, y = Vector3.up, n = look * Vector3.forward;
            float turn = calm ? 0f : t * 1.5f;
            Vector3 On(float a, float k) => at + (x * Mathf.Cos(a) + y * Mathf.Sin(a)) * (r * k);
            brush.Spot(at + Vector3.forward * .25f, 3.1f * r, 3.1f * r, GoldInk, .55f * cover, EffectBrush.Form.Light);
            brush.Ring(at, x * r, y * r, 0f, GoldInk, .26f * cover);
            brush.Ring(at, x * r, y * r, .55f, GoldWarm, .38f * cover, .95f);
            for (int i = 0; i < 16; i++)
            {
                float a = i / 16f * Mathf.PI * 2f - turn * .6f, w = i % 2 == 0 ? .10f : .07f;
                brush.Patch(On(a - w, .40f), On(a + w, .40f), On(a, i % 2 == 0 ? .77f : .62f), On(a, i % 2 == 0 ? .77f : .62f), i % 2 == 0 ? GoldLight : GoldInk, .95f * cover, .7f * cover);
            }
            for (int i = 0; i < 24; i++)
            {
                float a = i / 24f * Mathf.PI * 2f + turn, d = Rnd(6, i, 0) < .5f ? -.05f : .05f;
                Stroke(On(a, .85f), On(a, .945f), n, .006f, GoldLight, cover);
                Stroke(On(a, .87f + .05f * Rnd(5, i, 0)), On(a + d, .87f + .05f * Rnd(7, i, 0)), n, .005f, GoldLight, cover);
            }
            if (!calm)
            {
                float k = Mathf.Repeat(t / .26f, 1f);
                brush.Ring(at - n * .01f, x * (r * (.35f + .65f * k)), y * (r * (.35f + .65f * k)), .92f, GoldLight, .7f * (1f - k) * cover, .5f);
            }
            if (boost)
                for (int i = 0; i < 12; i++)
                {
                    float a = i / 12f * Mathf.PI * 2f - turn * 1.4f;
                    brush.Patch(On(a - .11f, 1.07f), On(a + .11f, 1.07f), On(a, 1.30f), On(a, 1.30f), GoldLight, .95f * cover, .3f * cover);
                }
            if (!whole) return;
            var flat = look * Quaternion.Euler(90f, 0f, 0f);
            goldParts.Add(hoop, Matrix4x4.TRS(at, flat, new Vector3(r, 1.9f, r)));
            goldParts.Add(hoop, Matrix4x4.TRS(at, flat, new Vector3(r * .97f, 1.9f, r * .97f)));
            goldParts.Add(hoop, Matrix4x4.TRS(at, flat, new Vector3(r * .82f, 1.3f, r * .82f)));
            goldParts.Add(hoop, Matrix4x4.TRS(at, flat, new Vector3(r * .38f, 1.3f, r * .38f)));
            goldParts.Add(crownPlate, Matrix4x4.TRS(at, look, new Vector3(.21f * r, .21f * r, .05f)));
        }

        /// <summary>The counter out of the Goldschild: gold behind the fist of the hook, the left one.</summary>
        bool DrawCounter(Special s, double now)
        {
            float t = Sec(now - s.at);
            if (t < .30f) s.limb.Add(now, HandOf(s.by, left: true));
            Comet(s.limb, now, s.at, s.at + 280, s.boost ? .30f : .22f, .12f, GoldInk, GoldWarm);
            return t < .45f;
        }

        /// <summary>Kronensturz: light breaks out of the floor, gold winds up around the body and a crown rises on the fist; at the top it shatters and falls.</summary>
        bool DrawRise(Special s, double now)
        {
            const float lift = .11f, top = .37f;
            var v = views[s.by]; bool calm = Fx.Reduced;
            float t = Sec(now - s.at), size = s.boost ? 1.35f : 1f;
            var hand = HandOf(s.by);
            if (double.IsNaN(s.end))
            {
                s.body.Add(now, v.root.position); s.limb.Add(now, hand);
                s.to = hand + new Vector3(0f, .13f, 0f);
                if (t < lift) s.x = v.root.position.x;
                if (!s.live || t >= top) { s.end = now; s.struck = t >= lift; }
            }
            double end = double.IsNaN(s.end) ? now : s.end;
            float off = double.IsNaN(s.end) ? -1f : Sec(now - s.end), up = t - lift;
            if (off < 0f && t < lift) Gather(s.seed, t, lift + .04f, hand, GoldInk, GoldLight, .55f);
            // Hit before it left the ground: nothing rises.
            if (off >= 0f && !s.struck) return false;
            var ground = new Vector3(s.x, .10f, 0f);
            if (Cue(s, 0, up)) { Sfx.Play("whoosh", .7f, 1.1f); Sfx.Play("chime", .5f, 1f); Shake(.2f * size); }
            Rays(s.x, (up + .02f) / .42f, .46f * size, 2.1f * size, .6f);
            Shock(up, s.x, 1.1f * size, GoldInk, .36f);
            Smoke(s.seed, up, ground, DustInk, 14, .32f, .60f, .18f, .6f, 0f, .7f);
            Splinters(s.seed + 1, up, ground, GoldLight, s.boost ? 34 : 22, 1.2f, 3f, .5f, .026f);
            Comet(s.limb, now, s.at + lift * 1000 + 40, end, .20f * size, .11f, GoldInk, GoldWarm);
            // Two ribbons wind up around the body.
            float rest = off < 0f ? 1f : 1f - off / .16f, since = Mathf.Min(.30f, Sec(end - s.at) - lift);
            if (!calm && rest > 0f && since > .02f)
                for (int i = 0; i < 2; i++)
                {
                    const int rows = 34;
                    for (int j = 0; j < rows; j++)
                    {
                        float k = j / (rows - 1f), a = i * Mathf.PI + 7.5f * k - t * 17f * s.face, r = (.34f + .16f * k) * size;
                        brush.way[j] = s.body.At(end - since * 1000 * k) + new Vector3(Mathf.Cos(a) * r, .55f - 1.35f * k * Mathf.Min(1f, since / .2f), Mathf.Sin(a) * r);
                        brush.wide[j] = .052f * size * Mathf.Pow(Mathf.Sin(Mathf.PI * Mathf.Clamp(k, .02f, .98f)), .7f);
                        brush.cover[j] = 1f - .75f * k;
                    }
                    brush.Ribbon(rows, i == 0 ? GoldWarm : GoldLight, .95f * rest, .55f);
                }
            float grown = calm ? 1f : Out((up - .02f) / .12f);
            if (off < 0f && up > .02f) Crown(s.to, .24f * size * grown, t, 1f);
            if (off < 0f) return true;
            // The crown breaks at the top of the way.
            if (Cue(s, 1, off)) { Sfx.Play("break", .5f, 1.6f); Sfx.Play("chime", .6f, 1.7f); }
            if (off < .14f && !calm) Crown(s.to, .24f * size * (1f + 1.1f * Out(off / .14f)), t, 1f - off / .14f);
            Flash(off, s.to, GoldInk, 1.5f * size, .2f);
            Coins(s.seed + 40, off, s.to, Vector3.one * .25f, s.boost ? 30 : 16, 1.3f, .9f, .75f, .05f);
            Splinters(s.seed + 2, off, s.to, GoldLight, 30, 1.9f * size, .5f, .5f, .028f);
            return off < .95f;
        }

        /// <summary>A crown of light around a rim of gold, open at the top.</summary>
        void Crown(Vector3 at, float r, float t, float cover)
        {
            const int spikes = 7;
            if (r <= .01f) return;
            float turn = Fx.Reduced ? .2f : t * 6f, low = -.30f * r, band = .30f * r, high = 1.25f * r;
            Vector3 On(float a, float y, float k) => at + new Vector3(Mathf.Cos(a) * r * k, y, Mathf.Sin(a) * r * k);
            brush.Spot(at + Vector3.forward * .2f, 4.4f * r, 4.4f * r, GoldInk, .75f * cover, EffectBrush.Form.Light);
            for (int i = 0; i < spikes; i++)
            {
                float a0 = i * Mathf.PI * 2f / spikes + turn, step = Mathf.PI * 2f / spikes, a1 = a0 + step, mid = a0 + step / 2f;
                // The far side lies behind and is darker.
                var ink = Mathf.Sin(mid) > 0f ? GoldInk : GoldWarm;
                brush.Patch(On(a0, low, 1f), On(mid, low, 1f), On(a0, band, 1.06f), On(mid, band, 1.06f), ink, .9f * cover, .9f * cover);
                brush.Patch(On(mid, low, 1f), On(a1, low, 1f), On(mid, band, 1.06f), On(a1, band, 1.06f), ink, .9f * cover, .9f * cover);
                brush.Patch(On(a0, band, 1.06f), On(a1, band, 1.06f), On(mid, high, 1.28f), On(mid, high, 1.28f), GoldLight, .95f * cover, .85f * cover);
                if (cover > .9f) goldParts.Add(star, Matrix4x4.TRS(On(mid, high, 1.28f), Quaternion.identity, Vector3.one * (.13f * r)));
            }
            if (cover <= .9f) return;
            goldParts.Add(hoop, Matrix4x4.TRS(at + Vector3.up * low, Quaternion.identity, new Vector3(r, 1f, r)));
            goldParts.Add(hoop, Matrix4x4.TRS(at + Vector3.up * band, Quaternion.identity, new Vector3(r * 1.06f, .8f, r * 1.06f)));
        }

        // ---- Schattenklan ------------------------------------------------------------------------------

        /// <summary>Schattenklinge: three sickles join to a star in the hand, whirl through the air and cut a cross where they hit.</summary>
        bool DrawBlade(Special s, double now)
        {
            bool calm = Fx.Reduced, cast = !double.IsNaN(s.cast);
            float t = Sec(now - s.at), shotAt = Sec(KombatSim.Moves["sKlinge"].shotAt), size = s.boost ? 1.4f : 1f;
            var hand = HandOf(s.by);
            float spin = calm ? 20f : -s.face * t * 1900f;
            if (!cast)
            {
                if (!s.live) return false;
                if (Cue(s, 0, t - .03f)) Sfx.Play("whoosh", .35f, 2.3f);
                Gather(s.seed, t, shotAt, hand, Violet, VioletLight);
                Smoke(s.seed, t - .02f, hand, ShadowMid, 6, .22f, .16f, .10f, .35f, 0f, .6f);
                float grown = Out((t - .04f) / .10f);
                Whirler(hand + new Vector3(s.face * .05f, .06f, -.05f), spin, size * grown, .5f * grown, s.face);
                return true;
            }
            float fly = Sec(now - s.cast);
            if (Cue(s, 5, fly)) s.from = hand;
            Smoke(s.seed + 1, fly, s.from, ShadowMid, 9, .26f, .30f, .08f, .4f, 0f, .7f);
            Flash(fly, s.from, Violet, .9f * size);
            double end = double.IsNaN(s.gone) ? now : s.gone;
            float left = double.IsNaN(s.gone) ? -1f : Sec(now - s.gone);
            var at = left < 0f ? ShotNow(s, fly) : ShotEnd(s);
            if (left < 0f || Cue(s, 2, left)) s.body.Add(now, at);
            Tail(s, now, end, size);
            if (left < 0f) { Whirler(at, spin, size, 1f, s.face); return true; }
            var spot = at;
            if (Cue(s, 1, left)) { Sfx.Play("crack", s.struck ? .7f : .4f, 1.8f); Sfx.Play("whoosh", .5f, 2f); if (s.boost && s.struck) Shake(.35f); }
            Flash(left, spot, Violet, (s.struck ? 1.4f : .9f) * size, .18f);
            // A cross of two cuts, one just after the other.
            for (int i = 0; i < (s.struck ? 2 : 1); i++)
            {
                float u = (left - .035f * i) / .26f;
                if (u < 0f || u >= 1f) continue;
                float open = calm ? 1f : Out(u * 2.2f);
                Cut(spot + Vector3.back * (.25f + .05f * i), (i == 0 ? 38f : -46f) * s.face, .85f * size * open, .10f * (i == 0 ? 1f : -1f), .085f * size * (1f - .75f * u), Violet, VioletLight, Mathf.Pow(1f - u, .8f));
            }
            if (s.boost) Shock(left, spot.x, 1.3f, Violet);
            Smoke(s.seed + 2, left, spot, ShadowInk, s.struck ? 12 : 7, .34f, .40f, .15f, .5f, .3f, .75f);
            Splinters(s.seed, left, spot, VioletLight, s.struck ? s.boost ? 44 : 28 : 14, 2.6f * size, .4f, .4f, .028f, new Vector3(s.face * 1.3f, .1f, 0f));
            return left < .65f;
        }

        /// <summary>The star of sickles and the light its points draw into the air.</summary>
        void Whirler(Vector3 at, float degrees, float size, float light, int face)
        {
            if (size <= .01f) return;
            var lean = Quaternion.Euler(0f, face * 16f, 0f);
            brush.Spot(at + Vector3.forward * .15f, 1.15f * size, 1.15f * size, Violet, .7f * light, EffectBrush.Form.Light);
            brush.Spot(at + Vector3.forward * .10f, .62f * size, .62f * size, ShadowInk, .85f * light, EffectBrush.Form.Cloud, degrees * .01f, 5f);
            for (int i = 0; i < 3; i++)
            {
                var blade = Matrix4x4.TRS(at, lean * Quaternion.AngleAxis(degrees + i * 120f, Vector3.forward), Vector3.one * size) * Matrix4x4.TRS(new Vector3(.02f, .155f, 0f), Quaternion.Euler(0f, 0f, 28f), Vector3.one * .92f);
                steelParts.Add(crescent, blade); edgeParts.Add(crescentEdge, blade);
            }
            steelParts.Add(eyePart, Matrix4x4.TRS(at, lean * Quaternion.Euler(90f, 0f, 0f), Vector3.one * (1.7f * size)));
            if (Fx.Reduced) return;
            const int rows = 14;
            for (int i = 0; i < 3; i++)
            {
                float head = (degrees + i * 120f + 95f) * Mathf.Deg2Rad, r = .37f * size;
                for (int j = 0; j < rows; j++)
                {
                    float k = j / (rows - 1f), a = head + face * 1.75f * k;
                    brush.way[j] = at + lean * new Vector3(Mathf.Cos(a) * r, Mathf.Sin(a) * r, -.03f);
                    brush.wide[j] = .045f * size * (1f - k) + .002f; brush.cover[j] = 1f - k;
                }
                brush.Ribbon(rows, i == 0 ? VioletLight : Violet, .95f * light, .6f);
            }
        }

        /// <summary>Behind the star: a dark lane with a bright seam and two threads that wind around it.</summary>
        void Tail(Special s, double now, double end, float size)
        {
            const float reach = .17f, fade = TailFade;
            if (Fx.Reduced || s.body.Empty || now >= end + fade) return;
            double tail = System.Math.Max(s.cast, now - reach * 1000);
            if (tail >= now) return;
            float rest = 1f - Mathf.Max(0f, (float)(now - end)) / fade;
            const int rows = 30;
            for (int layer = 0; layer < 4; layer++)
            {
                for (int i = 0; i < rows; i++)
                {
                    float k = i / (rows - 1f), wind = layer < 2 ? 0f : .15f * Mathf.Sin(Mathf.PI * Mathf.Min(1f, k * 1.5f)) * Mathf.Sin(k * 13f + Sec(now) * 45f + (layer - 2) * Mathf.PI);
                    brush.way[i] = s.body.At(now - (now - tail) * k) + new Vector3(0f, wind * size, -.02f * layer);
                    brush.wide[i] = size * (layer == 0 ? .24f : layer == 1 ? .13f : .020f) * Mathf.Pow(1f - k, .75f) * Mathf.Min(1f, Mathf.Sqrt(i / 4f));
                    brush.cover[i] = Mathf.Pow(1f - k, 1.1f) * rest;
                }
                brush.Ribbon(rows, layer == 0 ? Violet : layer == 1 ? ShadowInk : VioletLight, layer == 0 ? .8f : .95f, layer == 0 ? .85f : .5f);
            }
        }

        /// <summary>Sichelrutsch: a bow of shadow like a sickle cuts along the floor in front of the foot and leaves a burning seam.</summary>
        bool DrawSlide(Special s, double now)
        {
            const float go = .08f, stop = .43f, fade = .14f;
            var v = views[s.by]; bool calm = Fx.Reduced;
            float t = Sec(now - s.at), size = s.boost ? 1.4f : 1f;
            var bones = BonesOf(v);
            Vector3 right = bones.right ? bones.right.position : v.root.position, left = bones.left ? bones.left.position : right, foot = (right.x - left.x) * s.face > 0f ? right : left;
            if (double.IsNaN(s.end))
            {
                s.x = v.root.position.x; s.to = new Vector3(foot.x, 0f, 0f);
                if (!s.live || t >= stop) s.end = now;
            }
            float off = double.IsNaN(s.end) ? -1f : Sec(now - s.end), rest = off < 0f ? 1f : 1f - off / fade, on = Over(t, go - .03f, go + .05f);
            if (Cue(s, 0, t - go + .02f)) { Sfx.Play("whoosh", .8f, 1.3f); Sfx.Play("sizzle", .35f, 1.4f); }
            // The seam in the floor, burning out from where it began.
            float start = s.from.x - s.face * .15f, way = Mathf.Max(0f, (s.to.x - start) * s.face), late = Mathf.Max(0f, t - go);
            const int rows = 26;
            if (way > .05f && t < stop + .7f)
                for (int layer = 0; layer < 3; layer++)
                {
                    for (int i = 0; i < rows; i++)
                    {
                        float k = i / (rows - 1f), age = late - k * way / 8f;
                        brush.way[i] = new Vector3(start + s.face * way * k, .012f + .004f * layer, .02f * Mathf.Sin(k * 31f + s.seed));
                        brush.face[i] = Vector3.up;
                        brush.wide[i] = size * (layer == 0 ? .17f : layer == 1 ? .085f : .024f) * Mathf.Min(1f, Mathf.Min(k, 1f - k) * 9f + .1f);
                        brush.cover[i] = 1f - Over(age, .18f, .62f);
                    }
                    brush.Ribbon(rows, layer == 0 ? Violet : layer == 1 ? ShadowInk : VioletLight, (layer == 0 ? .75f : .95f) * on, layer == 1 ? .25f : .7f, true);
                }
            // Tongues of shadow lick out of the seam where the foot has passed.
            for (int i = 0; i < 18 && !calm; i++)
            {
                float d = (i + .3f + .5f * Rnd(s.seed, i, 1)) * .17f, u = (late - d / 8f) / (.26f + .18f * Rnd(s.seed, i, 2));
                if (d > way || u <= 0f || u >= 1f) continue;
                float tall = (.22f + .34f * Rnd(s.seed, i, 3)) * size * Mathf.Sin(Mathf.PI * Mathf.Min(1f, u * 1.15f));
                for (int j = 0; j < 7; j++)
                {
                    float k = j / 6f;
                    brush.way[j] = new Vector3(start + s.face * (d - .30f * k * k * (1f - .4f * u)) + .03f * Mathf.Sin(t * 26f + i + k * 5f) * k, .01f + tall * k, (Rnd(s.seed, i, 4) - .5f) * .22f);
                    brush.wide[j] = .062f * size * Mathf.Pow(1f - k, .8f) + .002f; brush.cover[j] = 1f - k * k;
                }
                brush.Ribbon(7, i % 3 == 0 ? VioletLight : i % 3 == 1 ? Violet : ShadowInk, .9f * (1f - u * u), .5f);
            }
            if (rest > 0f && t > go - .03f) Sickle(new Vector3(foot.x + s.face * .04f, .02f, -.12f), s.face, .62f * size, t, on * rest);
            Smoke(s.seed, t - go + .03f, new Vector3(s.from.x - s.face * .2f, .08f, 0f), DustInk, 12, .30f, .42f, .16f, .55f, 0f, .75f);
            for (int i = 0; i < 5; i++)
            {
                float d = .45f * i + .2f;
                if (d < way) Smoke(s.seed + 3 + i, late - d / 8f, new Vector3(start + s.face * d, .10f, .05f), i % 2 == 0 ? ShadowMid : ShadowInk, 4, .30f, .16f, .10f, .45f, 0f, .6f);
                if (d < way) Splinters(s.seed + 9 + i, late - d / 8f, new Vector3(start + s.face * d, .04f, -.1f), VioletLight, 7, 1f, 1.5f, .3f, .022f, new Vector3(-s.face * 1.2f, 0f, 0f));
            }
            return t < stop + .75f;
        }

        /// <summary>The bow in front of the foot: thick at the floor, its point curling back over the leg.</summary>
        void Sickle(Vector3 foot, int face, float r, float t, float cover)
        {
            const int rows = 22;
            bool calm = Fx.Reduced;
            for (int layer = 0; layer < 3; layer++)
            {
                for (int i = 0; i < rows; i++)
                {
                    float k = i / (rows - 1f), a = Mathf.Lerp(-.62f, 1.95f, k), flick = calm ? 0f : .02f * Mathf.Sin(k * 14f - t * 70f + layer);
                    // The bow opens backwards: its middle lies behind the foot.
                    brush.way[i] = foot + new Vector3(face * (Mathf.Cos(a) * r - r * .62f), Mathf.Max(.01f, r * .52f + Mathf.Sin(a) * r * .92f + flick), -.02f * layer);
                    brush.wide[i] = r * (layer == 0 ? .34f : layer == 1 ? .21f : .05f) * Mathf.Pow(Mathf.Sin(Mathf.PI * Mathf.Clamp(k * .93f + .05f, 0f, 1f)), .8f) + .001f;
                    if (layer == 2) brush.way[i] += new Vector3(face * Mathf.Cos(a), Mathf.Sin(a), 0f) * (brush.wide[i] * 3.2f);
                    brush.cover[i] = Mathf.Min(1f, k * 7f + .3f) * (1f - .55f * k * k);
                }
                brush.Ribbon(rows, layer == 0 ? Violet : layer == 1 ? ShadowInk : VioletLight, cover * (layer == 0 ? .85f : .95f), layer == 0 ? .8f : .3f);
            }
        }

        /// <summary>How deep (m) a fighter is drawn in the floor during the Schattenschritt.</summary>
        float Sunk(Kombatant b, double t)
        {
            if (b.act != "sSchritt" || Fx.Reduced) return 0f;
            return b.fired ? 1.25f * (1f - Out((Sec(t) - SchrittBack) / .07f)) : 1.9f * Mathf.Pow(Mathf.Clamp01((Sec(t) - .08f) / .12f), 1.6f);
        }

        /// <summary>Back on the floor (s after the start): after the step of the rules that moves it, before the strike.</summary>
        const float SchrittBack = .30f, SchrittAway = .20f;

        /// <summary>Schattenschritt: sinks into its own shadow, the shadow runs along the floor under the opponent, and the fighter comes up behind.</summary>
        bool DrawShadowStep(Special s, double now)
        {
            const float strike = .38f, over = .46f;
            var b = sim.players[s.by]; var v = views[s.by]; var foe = sim.players[1 - s.by]; bool calm = Fx.Reduced;
            float t = Sec(now - s.at), size = s.boost ? 1.3f : 1f;
            if (double.IsNaN(s.cast))
            {
                // Hit out of the start: the shadow closes again.
                if (!s.live) { if (double.IsNaN(s.end)) s.end = now; Pool(s.from.x, t, 1f, 1f - Sec(now - s.end) / .15f, 9f, size); return now < s.end + 150; }
                if (b.act == "sSchritt" && b.fired) { s.cast = now; s.to = W(b.x, 0f); }
                // Until the rules have moved the fighter: the place they will choose behind the opponent.
                else s.to = W(foe.x + System.Math.Sign(foe.x - b.x) * 1.1, 0f);
            }
            float a = s.from.x, z = s.to.x, side = Mathf.Sign(z - a);
            if (Cue(s, 0, t)) Sfx.Play("rumble", .45f, 1.9f);
            Pool(a, t, calm ? 1f : Out(t / .12f), 1f - Over(t, .30f, .48f), .18f, size);
            Smoke(s.seed, t - .12f, new Vector3(a, .25f, 0f), ShadowInk, 16, .46f, .45f, .55f, .5f, .3f, .8f);
            Splinters(s.seed, t - .15f, new Vector3(a, .15f, 0f), VioletLight, 20, 1.2f, 2f, .4f, .024f);
            // The shadow runs along the floor; its lane stays a moment, so one sees where it went.
            float run = calm ? 1f : Over(t, SchrittAway - .06f, SchrittBack - .02f), lane = Over(t, SchrittAway - .06f, SchrittAway) * (1f - Over(t, .44f, .72f)), length = Mathf.Abs(z - a);
            const int rows = 30;
            if (lane > 0f && length > .2f)
                for (int layer = 0; layer < 3; layer++)
                {
                    for (int i = 0; i < rows; i++)
                    {
                        float k = i / (rows - 1f), wave = calm ? 0f : .05f * Mathf.Sin(k * length * 5f - t * 32f + layer * .7f) * Mathf.Sin(Mathf.PI * k);
                        brush.way[i] = new Vector3(a + side * length * run * k, .014f + .003f * layer, wave);
                        brush.face[i] = Vector3.up;
                        brush.wide[i] = size * (layer == 0 ? .30f : layer == 1 ? .20f : .030f) * (.45f + .55f * k);
                        brush.cover[i] = Mathf.Clamp01(k * 1.4f + .15f + run - Over(t, .34f, .60f) * 1.3f);
                    }
                    brush.Ribbon(rows, layer == 0 ? Violet : layer == 1 ? ShadowInk : VioletLight, lane * (layer == 0 ? .7f : .95f), layer == 1 ? .2f : .7f, true);
                }
            // Its head: a hump with tongues that lean back.
            if (!calm && run is > 0f and < 1f)
                for (int i = 0; i < 7; i++)
                {
                    float x = a + side * (length * run - .10f * i), tall = (.52f - .05f * i) * size * (.8f + .2f * Mathf.Sin(t * 60f + i * 2f));
                    for (int j = 0; j < 7; j++)
                    {
                        float k = j / 6f;
                        brush.way[j] = new Vector3(x - side * .45f * k * k, .01f + tall * k, (Rnd(s.seed, i, 5) - .5f) * .25f);
                        brush.wide[j] = .11f * size * Mathf.Pow(1f - k, .8f) + .002f; brush.cover[j] = 1f - .6f * k;
                    }
                    brush.Ribbon(7, i % 2 == 0 ? ShadowInk : Violet, .95f, .35f);
                }
            float back = t - SchrittBack + .04f;
            if (double.IsNaN(s.cast) && back < 0f) return true;
            Pool(z, back, calm ? 1f : Out(back / .07f), 1f - Over(t, .50f, .72f), .12f, size);
            if (Cue(s, 1, back)) Sfx.Play("splash", .55f, .9f);
            Shock(back - .03f, z, 1f * size, Violet, .30f);
            Smoke(s.seed + 1, back - .02f, new Vector3(z, .45f, 0f), ShadowInk, 18, .50f, .50f, .60f, .55f, .8f, .8f);
            Splinters(s.seed + 1, back - .03f, new Vector3(z, .2f, 0f), VioletLight, s.boost ? 34 : 22, 1.4f, 3f, .45f, .026f);
            // The strike.
            if (t > SchrittBack && s.live && t < over + .02f) s.limb.Add(now, HandOf(s.by));
            Comet(s.limb, now, s.at + strike * 1000 - 50, s.at + over * 1000, .16f * size, .09f, Violet, VioletLight);
            float cut = (t - strike) / .22f;
            if (cut >= 0f && (s.live || s.struck))
            {
                if (!s.struck) { s.struck = true; s.foeAt = new Vector3(v.root.position.x + b.face * .72f, v.root.position.y + .32f, -.3f); s.face = b.face; }
                if (cut < 1f) Cut(s.foeAt, -62f * s.face, .72f * size * (calm ? 1f : Out(cut * 2.5f)), .22f * s.face, .10f * size * (1f - .75f * cut), Violet, VioletLight, Mathf.Pow(1f - cut, .8f));
            }
            return t < 1f;
        }
    }
}

using System.Collections.Generic;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// "Goldene Statue" and "Schattenschlund" with the moments and effects of the web view (finishScene.ts,
    /// finisherEffects.ts). Both figures play on as in the fight; these are the props and effects around the loser and what
    /// becomes of them. Functions of the time of the rules; reduced motion and a finished fight show the end picture.
    /// </summary>
    public partial class KombatGame
    {
        /// <summary>Seconds into the phase: light falls, gold climbs, the pose stands still, the statue cracks and bursts; the floor opens, arms reach, the loser sinks, it shuts.</summary>
        const float StatueStill = 1.3f, StatueRise = .5f, StatueFull = 2.1f, StatueBurst = 2.9f, MawReach = .4f, MawSink = 1.3f, MawGone = 2.7f, MawShut = 2.8f, MawClosed = 3.3f, MawDeep = 2.3f;
        StatueSet statue; MawSet maw; FinishSet finishing;

        /// <summary>The running scene of the two, null outside it.</summary>
        FinishSet Finishing()
        {
            string id = sim.finisher == "fatality" && sim.phase is "fatality" or "end" && sim.winner != null && sim.loser != null ? sim.Finisher()?.id : null;
            FinishSet now = id == "statue" ? statue ??= new StatueSet(this) : id == "schlund" ? maw ??= new MawSet(this) : null;
            if (finishing != null && finishing != now) { finishing.Rest(); finishing = null; }
            int w = now == null ? -1 : Seat(sim.winner), l = now == null ? -1 : Seat(sim.loser);
            if (w < 0 || l < 0) return null;
            if (now.run == null) now.Begin(w, l);
            return finishing = now;
        }
        void EndFinish() { finishing?.Rest(); finishing = null; }
        float FinishTime() => sim.phase == "end" || Fx.Reduced ? 99f : Sec(sim.time - sim.phaseAt);
        /// <summary>Where the loser is and what has become of them, before the figures are placed.</summary>
        void DrawFatality() => Finishing()?.Suffer(FinishTime());
        void LateFinish()
        {
            if (finishing?.run == null) return;
            var on = finishing.Loser; int face = on.root.position.x >= finishing.Winner.root.position.x ? 1 : -1;
            finishing.Place(on.root.position.x - face * (float)KombatSim.UltiGap, face); finishing.Actors(finishing.Winner, on); finishing.Draw(FinishTime());
        }

        abstract class FinishSet : UltiSet
        {
            readonly string id;
            protected FinishSet(KombatGame game, string id) : base(game, "Fatality " + id) => this.id = id;
            public View Winner => g.views[run.by];
            public View Loser => g.views[run.on];
            public void Begin(int w, int l) => run = new UltiRun { plan = new KombatUlti { act = id, length = 5000 }, by = w, on = l, face = 1, seed = ++g.specialSeed };
            protected override (float k, float z, float y) Trunk(float t) => (0f, Gap, 1f);
            public abstract void Suffer(float t);
            public override void Rest() { base.Rest(); run = null; }
        }

        // ---- Goldene Statue -----------------------------------------------------------------------------

        /// <summary>Light falls on the loser, a ring climbs up the body and leaves gold behind; the statue cracks and bursts into coins.</summary>
        sealed class StatueSet : FinishSet
        {
            const int Coins = 60, Shards = 70;
            readonly Coat gilt = new(); readonly Transform hoop; readonly SolidBrush.Part shard; readonly List<Puff> blaze = new(), dust = new();

            public StatueSet(KombatGame game) : base(game, "statue")
            {
                spark = GoldLight * 1.4f; shard = new SolidBrush.Part(Plates.Tube(1f, .001f, 1.7f, Vector3.down * .5f, 3, 1));
                var metal = Toon(Palette.SpellGold, 0f, .6f, Palette.SpellGold * .7f); hoop = new GameObject("Goldring").transform; hoop.SetParent(frame, false);
                Part(hoop, "Reif", Torus(.56f, .04f, 48, 8), metal, Vector3.zero, Vector3.one, false); Part(hoop, "Saum", Torus(.70f, .016f, 48, 6), metal, Vector3.zero, Vector3.one, false);
                for (int i = 0; i < 12; i++) { float a = i / 12f * Mathf.PI * 2f; Part(hoop, "Zacke", Ico(), metal, V(Mathf.Cos(a) * .63f, .02f, Mathf.Sin(a) * .63f), Vector3.one * .085f, false); }

                Vector3 At(float y) => V(0f, y, Gap);
                blaze.AddRange(Puffs.Burst(StatueBurst, At(1f), 54, 4.2f, .27f, .42f, 1f, 402, default, .1f, .35f, .95f, 1.6f, 1.35f, .22f)); blaze.AddRange(Puffs.Ring(StatueBurst, At(.08f), 34, 4f, .16f, .45f, 403, .2f, .4f));
                var dice = Plates.Dice(421); for (int i = 0; i < 18; i++) { float a = dice() * 6.283f; dust.Add(Puffs.Of(StatueBurst + .03f, .7f + .3f * dice(), At(.2f + .5f * dice()), V(Mathf.Cos(a) * 1.7f, .5f, Mathf.Sin(a) * 1.7f), .26f, .35f, .5f, 1f, 2f, dice())); }
                Fire(dust, PuffLook.Smoke.Pushed(-.3f)); Fire(blaze, PuffLook.Sun);
                Flash(0f, At(.2f), GoldInk, 1.6f, .25f); Flash(StatueStill, At(1.1f), GoldLight, 1.9f, .3f); Sparks(StatueStill, At(1f), 40, 1.6f, .5f, .6f, .02f);
                Flash(StatueBurst, At(1f), GoldLight, 3.4f, .3f); Flash(StatueBurst, At(1f), GoldInk, 2.4f, .45f); Shock(StatueBurst, 2f, GoldLight, .5f); Sparks(StatueBurst, At(1f), 60, 3.6f, 1f, .55f, .022f);
                Cue(0f, () => Sfx.Play("chime", .7f, .6f)); Cue(StatueRise, () => Sfx.Play("whoosh", .6f, .6f)); Cue(StatueStill, () => Sfx.Play("chime", .9f, .8f));
                Cue(StatueFull, () => Sfx.Play("crack", .6f, 1.1f)); Cue(StatueFull + .4f, () => Sfx.Play("crack", .8f, .9f));
                Cue(StatueBurst, () => { Sfx.Play("break", 1f, .9f); Sfx.Play("chime", 1f, 1.4f); g.Shake(.6f); });
            }

            static float Height(float t) => .04f + 1.98f * Over(t, StatueRise, StatueFull);

            public override void Suffer(float t)
            {
                var v = Loser;
                if (t >= StatueStill && !v.frozen) { v.frozen = true; if (v.figure.animator) v.figure.animator.speed = 0f; }
                v.statueBurst = t >= StatueBurst;
                float tremble = Fx.Reduced || t < StatueFull || t >= StatueBurst ? 0f : .018f * Mathf.Sin(t * 171f) * Smooth((t - StatueFull) / .5f);
                v.figure.transform.localPosition = V(tremble, 0f, 0f);
                if (t < StatueRise || t >= StatueBurst) gilt.Off();
                else gilt.Gild(v, t >= StatueFull ? 9f : Height(t), Fx.Reduced ? 0f : Over(t, StatueFull, StatueBurst), .5f * (1f - Smooth(Mathf.Abs(t - StatueStill) / .25f)) + .9f * Over(t, StatueBurst - .25f, StatueBurst));
            }

            protected override void Live(float t)
            {
                Vector3 At(float y) => World(V(0f, y, Gap)); var brush = g.brush;
                // The shaft of light: a wide one behind the body, a bright core.
                float on = Over(t, 0f, .3f) * (1f - Over(t, 1.2f, 1.7f));
                if (on > .01f)
                    for (int layer = 0; layer < 3; layer++)
                    {
                        const int rows = 14; float wide = (layer == 0 ? .78f : layer == 1 ? .46f : .2f) * (.7f + .3f * on);
                        for (int i = 0; i < rows; i++) { float k = i / (rows - 1f); brush.way[i] = At(5.4f * k) + Vector3.forward * (layer == 2 ? -.3f : .4f); brush.wide[i] = wide; brush.cover[i] = Mathf.Min(1f, .55f + k) * (layer == 2 ? .22f : 1f); }
                        brush.Ribbon(rows, layer == 0 ? GoldInk : GoldLight, on * (layer == 0 ? .5f : .55f), 1f);
                    }
                // A pool of light under the feet.
                float pool = Over(t, 0f, .25f) * (1f - Over(t, StatueBurst - .1f, StatueBurst + .3f));
                brush.Ring(At(.018f), Vector3.right * .95f, Vector3.forward * .95f, 0f, GoldInk, .42f * pool, .9f);
                // The ring, its glow and the gold dust that rises with it.
                float u = (t - StatueRise) / (StatueFull - StatueRise), y = Height(t); hoop.gameObject.SetActive(u > 0f && u < 1.06f);
                if (u > 0f && u < 1.06f)
                {
                    float k = Mathf.Min(1f, u * 9f) * (1f - Smooth((u - 1f) / .06f)) * (1.7f - .7f * Mathf.Min(1f, u * 9f));
                    hoop.localPosition = V(0f, y, Gap); hoop.localScale = Vector3.one * Mathf.Max(.01f, k); hoop.localRotation = Quaternion.Euler(0f, t * 183f, 0f);
                }
                if (u > 0f && u < 1f)
                {
                    brush.Ring(At(y), Vector3.right * .8f, Vector3.forward * .8f, .55f, GoldLight, .75f * Mathf.Min(1f, u * 8f), .85f);
                    for (int i = 0; i < 26; i++)
                    {
                        float late = Mathf.Repeat(t * .9f + Rnd(403, i, 1), 1f), a = Rnd(403, i, 2) * 6.283f + t * 1.6f, far = .45f + .35f * Rnd(403, i, 3), size = .06f + .05f * Rnd(403, i, 4);
                        brush.Spot(At(y - .1f + .75f * late) + new Vector3(Mathf.Cos(a) * far, 0f, Mathf.Sin(a) * far), size, size, i % 2 == 0 ? GoldInk : GoldLight, .95f * (1f - late), EffectBrush.Form.Light);
                    }
                }
                // Splinters fall out of the cracks before it all goes, then coins and shards; the coins stay where they fall.
                for (int i = 0; i < 40; i++) Piece(406, i, t - StatueFull - .15f - .6f * i / 40f, 1.1f, .3f, .5f, .022f);
                for (int i = 0; i < Shards; i++) Piece(422, i, t - StatueBurst, 2.6f, 1.8f, 1.1f, .05f);
                if (t < StatueBurst) return;
                for (int i = 0; i < Coins; i++)
                {
                    const float fall = 14f; float from = .2f + 1.5f * Rnd(402, i, 1), up = 1.5f + 4.8f * Rnd(402, i, 2), land = (up + Mathf.Sqrt(up * up + 2f * fall * from)) / fall, s = Mathf.Min(t - StatueBurst, land);
                    var p = At(0f) + new Vector3((Rnd(402, i, 3) - .5f) * .5f + (Rnd(402, i, 4) - .5f) * 4.4f * s, Mathf.Max(.012f + i * .0001f, from + up * s - fall / 2f * s * s), (Rnd(402, i, 5) - .5f) * .4f + (Rnd(402, i, 6) - .5f) * 2.4f * s);
                    p.x = Mathf.Clamp(p.x, (float)KombatSim.ArenaX0, (float)KombatSim.ArenaX1); float turn = Rnd(402, i, 7) * 360f, spin = (520f + 680f * Rnd(402, i, 8)) * s;
                    g.goldParts.Add(g.coinPart, Matrix4x4.TRS(p, s >= land ? Quaternion.Euler(0f, turn, 0f) : Quaternion.Euler(turn + spin, turn, spin * .7f), Vector3.one * .085f));
                }
            }

            /// <summary>One piece of the statue: thrown from somewhere on the body, falls, melts away.</summary>
            void Piece(int seed, int i, float age, float speed, float up, float life, float size)
            {
                float u = age / (life * (.6f + .5f * Rnd(seed, i, 1))); if (Fx.Reduced || u < 0f || u >= 1f) return;
                var p = World(V((Rnd(seed, i, 8) - .5f) * .4f, .25f + 1.4f * Rnd(seed, i, 9), Gap + (Rnd(seed, i, 10) - .5f) * .4f)) + Fling(seed, i, speed, up) * age + Vector3.down * (5.4f * age * age);
                p.y = Mathf.Max(size, p.y); float s = size * (.5f + Rnd(seed, i, 11)) * (1f - u * u * u);
                g.goldParts.Add(shard, Matrix4x4.TRS(p, Quaternion.Euler(age * 700f * Rnd(seed, i, 12) + i * 40f, i * 77f, age * 500f), new Vector3(s, s * .8f, s * .45f)));
            }

            public override void Rest() { gilt.Off(); hoop.gameObject.SetActive(false); base.Rest(); }
        }

        // ---- Schattenschlund ----------------------------------------------------------------------------

        /// <summary>The floor opens into a dark whirl with fangs, arms of shadow wind around the loser and pull them down, it snaps shut.</summary>
        sealed class MawSet : FinishSet
        {
            const float Size = 1.15f, Narrow = .72f; const int Fangs = 15, Arms = 6, Rows = 40;
            readonly SolidBrush.Part fang; readonly List<Puff> lips = new(), bite = new(), breath = new(); readonly Vector3[] way = new Vector3[Rows]; readonly float[] wide = new float[Rows];

            public MawSet(KombatGame game) : base(game, "schlund")
            {
                spark = VioletLight * 1.5f; fang = new SolidBrush.Part(Plates.Chipped(Plates.Tube(.1f, .002f, 1f, default, 5, 2), 0f, 1));
                Vector3 floor = V(0f, .12f, Gap); var dice = Plates.Dice(504);
                // Flames of shadow lick over the edge, again and again.
                for (int i = 0; i < 54; i++) { float a = (i + dice()) / 54f * 6.283f, r = Size * (.98f + .08f * dice()); lips.Add(Puffs.Of(.7f * dice(), .42f + .2f * dice(), V(Mathf.Cos(a) * r * Narrow, .02f, Gap + Mathf.Sin(a) * r), V(0f, .6f + .5f * dice(), 0f), .13f + .06f * dice(), .1f, .8f, 1.5f, 1.1f, dice())); }
                for (int i = 0; i < 20; i++) { float a = dice() * 6.283f; breath.Add(Puffs.Of(.05f + .15f * dice(), .8f + .3f * dice(), floor, V(Mathf.Cos(a) * 1.9f, .4f, Mathf.Sin(a) * 1.7f), .26f, .2f, .7f, 1f, 1.9f, dice())); }
                for (int i = 0; i < 30; i++) { float a = dice() * 6.283f, out1 = .4f + 1.4f * dice(); breath.Add(Puffs.Of(MawShut + .08f, .8f + .4f * dice(), floor + Vector3.up * (.3f * dice()), V(Mathf.Cos(a) * out1, 1f + 1.5f * dice(), Mathf.Sin(a) * out1), .32f, .5f, .7f, 1f, 1.9f, dice())); }
                bite.AddRange(Puffs.Burst(MawShut + .06f, floor + Vector3.up * .3f, 46, 3.6f, .24f, .42f, .8f, 506, Vector3.up, .1f, .4f, .95f, 1.5f, 1.4f, .2f)); bite.AddRange(Puffs.Ring(MawShut + .08f, floor, 34, 3.8f, .16f, .45f, 507, .3f, .5f));
                Fire(breath, PuffLook.Shade.Pushed(-.2f)); Fire(bite, PuffLook.Night);
                Flash(0f, floor, Violet, 1.6f, .25f); Shock(0f, 1.5f, Violet, .5f); Flash(MawShut + .08f, floor + Vector3.up * .3f, Violet, 3f, .28f); Shock(MawShut + .1f, 1.9f, Violet, .45f); Sparks(MawShut + .08f, floor, 60, 1.6f, 3.4f, .8f, .02f);
                Cue(0f, () => { Sfx.Play("rumble", .8f, .6f); Sfx.Play("whoosh", .8f, .45f); g.Shake(.2f); }); Cue(MawReach, () => Sfx.Play("whoosh", .7f, .7f)); Cue(MawSink, () => { Sfx.Play("rumble", .7f, .8f); Sfx.Play("crack", .5f, .8f); });
                Cue(MawShut + .06f, () => { Sfx.Play("break", .9f, .6f); Sfx.Play("thud", 1f, .7f); Sfx.Play("whoosh", .9f, .5f); g.Shake(.8f); });
            }

            public override void Suffer(float t) => Loser.sink = Over(t, MawSink, MawGone) * MawDeep;

            protected override void Live(float t)
            {
                float open = Out(Mathf.Clamp01(t / .7f)) * (1f - Over(t, MawShut, MawClosed)), r = Size * open, pull = Over(t, MawSink, MawGone), snap = Out(Mathf.Clamp01((t - MawShut) / .1f)); var brush = g.brush;
                if (r > .01f)
                {
                    Vector3 middle = World(V(0f, .014f, Gap)), x = Vector3.right * r, z = Vector3.forward * (r * Narrow);
                    brush.Ring(middle, x, z, 0f, new Color(.004f, .0005f, .012f), 1f); Whirl(t, r);
                    brush.Ring(middle + Vector3.up * .012f, x * 1.1f, z * 1.1f, .8f, Violet, .95f * Mathf.Min(1f, r * 3f), .6f); brush.Ring(middle + Vector3.up * .014f, x * 1.02f, z * 1.02f, .95f, VioletLight, .9f, .5f);
                    if (open > .5f && !Fx.Reduced) g.flames.Draw(lips, t, PuffLook.Night.Fading(Mathf.Clamp01(open * 2f - 1f) * .85f), to, default, .72f);
                    brush.Spot(World(V(0f, .5f, Gap)) + Vector3.forward * .5f, 3.4f * open, 2.4f * open, Violet, .22f * open, EffectBrush.Form.Light);
                }
                // Fangs stand around the edge; they rise while the loser sinks and bite when it shuts.
                float up = Over(t, .35f, 1f) * (.42f + .3f * pull) * (1f - Over(t, MawShut + .16f, MawClosed));
                if (up > .01f)
                    for (int i = 0; i < Fangs; i++)
                    {
                        float a = (i + .3f * Rnd(503, i, 1)) / Fangs * 6.283f; var foot = V(Mathf.Sin(a) * r * 1.02f * Narrow, 0f, Gap + Mathf.Cos(a) * r * 1.02f); var lean = V(-Mathf.Sin(a) * Narrow, 0f, -Mathf.Cos(a)) * (.28f + .95f * snap) + Vector3.up;
                        g.steelParts.Add(fang, Matrix4x4.TRS(World(foot), Quaternion.FromToRotation(Vector3.up, to.MultiplyVector(lean)), new Vector3(1.1f, up * (.75f + .55f * Rnd(503, i, 2)) * (1f + .35f * snap), 1.1f)));
                    }
                Grab(t, r, pull); Hold2(t);
            }

            /// <summary>Wisps that run round the middle and into the deep.</summary>
            void Whirl(float t, float r)
            {
                var brush = g.brush; const int rows = 22;
                for (int i = 0; i < 13; i++)
                {
                    bool light = i % 3 == 0; float turn = (i + .5f * Rnd(501, i, 1)) / 13f * 6.283f + (Fx.Reduced ? 0f : t * (light ? 3.4f : 2.1f)), outer = .72f + .24f * Rnd(501, i, 2), wound = 3f + 1.4f * Rnd(501, i, 3);
                    for (int k = 0; k < rows; k++)
                    {
                        float u = k / (rows - 1f), a = turn + wound * u, far = r * Mathf.Lerp(outer, .1f, Mathf.Pow(u, .8f));
                        brush.way[k] = World(V(Mathf.Sin(a) * far * Narrow, .018f + .001f * (i % 4), Gap + Mathf.Cos(a) * far)); brush.face[k] = Vector3.up; brush.wide[k] = (light ? .022f : .05f) * (1.1f - u) * r; brush.cover[k] = Mathf.Sin(Mathf.PI * Mathf.Min(1f, .08f + u));
                    }
                    brush.Ribbon(rows, light ? VioletLight : Violet, light ? .7f : .5f, .9f, true);
                }
            }

            /// <summary>Arms of shadow: out of the edge up in a bow, then in windings around the body; with it they go down.</summary>
            void Grab(float t, float r, float pull)
            {
                float reach = Over(t, MawReach, 1.2f) * (1f - Over(t, 2.6f, 3f)), sway = Fx.Reduced ? 0f : t; if (reach < .03f) return;
                for (int i = 0; i < Arms; i++)
                {
                    float from = (i + .3f) / Arms * 6.283f, wind = (i % 2 == 1 ? 1f : -1f) * (6.2f + 1.1f * (i % 3)), high = .52f + .11f * (i * 2 % 5);
                    for (int k = 0; k < Rows; k++)
                    {
                        float u = k / (Rows - 1f), w = u * reach, a = from + wind * Mathf.Max(0f, w - .25f) + .16f * Mathf.Sin(sway * 5f + from * 3f + w * 5f) * w, far = Mathf.Lerp(.8f * r, .27f, Over(w, .05f, .42f)) + .05f * Mathf.Sin(w * 9f + from);
                        float y = (.42f * Mathf.Sin(Mathf.Min(1f, w * 2.6f) * Mathf.PI / 2f) + 1.55f * high * Over(w, .2f, 1.05f)) * (1f - .82f * pull);
                        way[k] = World(V(Mathf.Sin(a) * far * Mathf.Lerp(Narrow, 1f, w), y, Gap + Mathf.Cos(a) * far)); wide[k] = .074f * Mathf.Pow(1f - u, .7f) + .005f;
                        g.brush.way[k] = way[k] + Vector3.forward * .02f; g.brush.wide[k] = wide[k] * 2.1f; g.brush.cover[k] = 1f;
                    }
                    g.brush.Ribbon(Rows, Violet, .7f, 1f); g.steelParts.Tube(way, wide, Rows);
                }
            }

            /// <summary>The winner holds it open with the hand that is further ahead.</summary>
            void Hold2(float t)
            {
                float on = Over(t, -.05f, .2f) * (1f - Over(t, MawShut + .1f, MawClosed)); if (on <= .01f || !by.Whole) return;
                Vector3 a = by.Palm(0), b = by.Palm(1), palm = (a.x - b.x) * face > 0f ? a : b; var brush = g.brush;
                brush.Spot(palm, .7f, .7f, Violet, .75f * on, EffectBrush.Form.Light); brush.Spot(palm, .28f, .28f, VioletLight, .95f * on, EffectBrush.Form.Light);
                if (Fx.Reduced) return;
                for (int i = 0; i < 3; i++)
                {
                    for (int k = 0; k < 12; k++) { float u = k / 11f, w = t * 9f + i * 2.094f - u * 2.2f; brush.way[k] = palm + new Vector3(.17f * Mathf.Cos(w), .17f * Mathf.Sin(w), .05f * Mathf.Cos(w)); brush.wide[k] = .016f * (1f - u) + .001f; brush.cover[k] = 1f - u; }
                    brush.Ribbon(12, i == 0 ? VioletLight : Violet, .9f * on, 0f);
                }
            }
        }
    }
}

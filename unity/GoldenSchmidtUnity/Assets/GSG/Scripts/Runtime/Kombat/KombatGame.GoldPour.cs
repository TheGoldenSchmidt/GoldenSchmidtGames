using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// "Goldene Statue", fatality of the Goldene Garde (web: src/three/goldPourFinish.ts): a punch into the belly, then a
    /// crucible of molten gold over the kneeling loser. He sets as a statue that cracks and bleeds; a hammer takes his
    /// raised forearms, then the rest, and a boot the head.
    /// </summary>
    public partial class KombatGame
    {
        sealed class GoldPourScene : FinishScene
        {
            const float G = 9.81f;
            static readonly Color Hot = C("#ff7a0a") * 1.3f, Glow = C("#ffc04a") * 1.4f;
            readonly float knees, forge, tilt, pour, empty, toss, still, crack, call, burst, stomp, end; readonly float[] blows; readonly Coat coat = new();
            float reachPour, reachBlow, crown = .12f; bool bare;

            public GoldPourScene(KombatGame game, SceneData scene, View attacker, View victim, Dismember torn) : base(game, scene, attacker, victim, torn)
            {
                delay = 380f; blows = data.blows.Select(b => b / 1000f).ToArray();
                knees = data.Sec("knees"); forge = data.Sec("forge"); tilt = data.Sec("tilt"); pour = data.Sec("pour"); empty = data.Sec("empty"); toss = data.Sec("toss"); still = data.Sec("still"); crack = data.Sec("crack"); call = data.Sec("call"); burst = data.Sec("burst"); stomp = data.Sec("stomp"); end = data.Sec("end");
            }
            public override (float, float, float, float, float) Shot => (0f, 600f, .30f, 2.75f, 5.6f);

            protected override float Way(float t) => bare ? 0f : Lerp(Lerp(own, reachPour, Over(t, forge + .1f, tilt)), reachBlow, Over(t, toss + .1f, call + .3f));
            protected override void Fit()
            {
                bare = true;
                foreach (float t in new[] { pour + .15f, pour + .5f }) { Sample(t); reachPour += (Spot(loser.head).z - (Grip(true).z + .17f)) / 2f; }
                for (int i = 0; i < 2; i++)
                {
                    Sample(blows[i]); var goal = i == 0 ? (Spot(loser.hand[0]) + Spot(loser.hand[1]) + Spot(loser.lowerArm[0]) + Spot(loser.lowerArm[1])) / 4f : Vector3.Lerp(Spot(loser.hips), Spot(loser.chest), .75f); var grip = Grip(Both(blows[i]));
                    reachBlow += (goal.z - grip.z - Mathf.Sqrt(Mathf.Max(.1f, Hammer * Hammer - (goal.y - grip.y) * (goal.y - grip.y)))) / 2f; goals.Add((blows[i], goal));
                }
                bare = false;
            }

            protected override void Build()
            {
                // The gold remembers where everything was when he set.
                Sample(still, on); float top = body.Mark(space, Vector3.Lerp(Spot(loser.hips), Spot(loser.chest), .5f), Spot(loser.upperArm[0]), Spot(loser.upperArm[1])); var chest = Spot(loser.chest); var hips = Spot(loser.hips);
                coat.Pour(on, NoGold, 0f, 0f, fluid); body.Freeze(space, t => Sample(t, on)); var skull = body.fragments.Find(f => f.piece == Piece.Head); if (skull != null) crown = skull.reach * .75f;
                Part(t =>
                {
                    float u = Mathf.Clamp01((t - pour - .06f) / (still - pour)), heat = calm ? .15f : .15f + 1f - Over(t, empty - .1f, still + .9f);
                    coat.Pour(on, t < pour + .06f ? NoGold : Lerp(top + .22f, -.45f, Mathf.Pow(u, .85f)), heat, .30f * Over(t, crack, crack + .5f) + (t >= blows[0] ? .7f : 0f), fluid);
                });
                var spot = Record(.2f, burst, ("head", loser.head), ("neck", loser.neck), ("chest", loser.chest), ("hips", loser.hips), ("elbowL", loser.lowerArm[0]), ("elbowR", loser.lowerArm[1]), ("handL", loser.hand[0]), ("handR", loser.hand[1]));
                var red = Toon(molten ? Palette.Hex("#e0600c") : Palette.Hex("#7d0a10"), 0f, 0f, molten ? Palette.Hex("#8a2a00") : (Color?)null);

                float punch = data.contacts[0] / 1000f; Splash(punch, spot("head", punch), 14f, V(0f, .6f, -1.2f), .7f, .010f); Flash(punch, Vector3.Lerp(spot("hips", punch), spot("chest", punch), .5f), Color.white, .9f, .14f);
                Crucible(spot, hips, chest); HammerIn(); FirstBlow(blows[0], spot); SecondBlow(blows[1], hips, red, skull); Stomp(skull, red);
                Sweep(Hammer, .17f, GoldInk, GoldLight, 11, .12f, .08f); Sounds();
            }
            const float NoGold = 100f;

            // ---- the crucible ------------------------------------------------------------------------------

            Vector3 Hold => Grip(true);
            /// <summary>How far it is tipped (radians).</summary>
            float Lean(float t)
            {
                (float at, float to)[] way = { (tilt, 0f), (pour, 74f), (pour + .3f, 104f), (empty, 126f), (toss, 60f) }; float v = 0f; for (int i = 1; i < way.Length; i++) v = Lerp(v, way[i].to, Over(t, way[i - 1].at, way[i].at)); return v * Mathf.Deg2Rad;
            }
            Vector3 Lip(float t) => Hold + About(Lean(t), V(0f, .13f, .15f));

            /// <summary>Black iron with a glowing rim: brought up out of light, tipped, thrown away.</summary>
            void Crucible(System.Func<string, float, Vector3> spot, Vector3 hips, Vector3 chest)
            {
                var pot = Thing("Tiegel"); var iron = Own(Glowing(Palette.Hex("#3b2f2a"), Palette.Hex("#ff8a14"), 5f, .05f, .5f, true)); var hoop = Toon(Palette.Hex("#ffa62e"), 0f, .4f, Palette.Hex("#ff6a08")); var gold = Toon(Palette.SpellGold, 0f, .5f, Palette.SpellGold * .35f);
                Vector2 P(float x, float y) => new(x, y);
                Add(pot, Lathe(new[] { P(0f, -.15f), P(.09f, -.15f), P(.125f, -.12f), P(.150f, -.02f), P(.160f, .10f), P(.175f, .13f), P(.150f, .135f), P(.138f, .10f), P(.12f, 0f), P(0f, -.09f) }, 22), iron);
                Add(pot, Plates.Joined(Set(Torus(.166f, .013f, 26, 6), V(0f, .128f, 0f)), Set(Torus(.055f, .015f, 14, 6), V(.195f, .03f, 0f), WebSpace.About(Mathf.PI / 2f, Vector3.right)), Set(Torus(.055f, .015f, 14, 6), V(-.195f, .03f, 0f), WebSpace.About(Mathf.PI / 2f, Vector3.right))), hoop);
                Add(pot, Set(MeshOf(g.crownPlate), V(-.163f, .02f, 0f), WebSpace.About(-Mathf.PI / 2f, Vector3.up), V(.05f, .05f, .05f)), gold, false);
                var melt = Thing("Schmelze", pot); Add(melt, Plates.Tube(.142f, .142f, .004f, default, 20, 1), Toon(Palette.Hex("#ffb93c"), 0f, 0f, Palette.Hex("#ff9a1e")), false); WebSpace.Put(melt, V(0f, .088f, 0f));
                Sample(toss, by); var thrown = Hold; var v = V(1.3f, 2.4f, -1.9f); float land = (v.y + Mathf.Sqrt(v.y * v.y + 2f * G * (thrown.y - .16f))) / G;
                Part(t =>
                {
                    pot.gameObject.SetActive(t >= forge); if (t < forge) return;
                    melt.localScale = Vector3.one * Lerp(1f, .5f, Over(t, pour, pour + .5f)); melt.gameObject.SetActive(t < empty); iron.SetFloat("_Heat", .25f + .5f * (1f - Over(t, empty, end)));
                    if (t < toss) { WebSpace.Put(pot, Hold, WebSpace.About(Lean(t), Vector3.right), Vector3.one * Mathf.Max(.01f, calm ? 1f : Cube((t - forge) / .25f))); return; }
                    float u = t - toss, k = Mathf.Min(u, land), hop = Mathf.Clamp(u - land, 0f, .3f); var p = thrown + v * (k + .4f * hop); p.y = u < land ? thrown.y + v.y * k - G / 2f * k * k : .165f + 1.47f * hop - 4.9f * hop * hop;
                    WebSpace.Put(pot, p, WebSpace.Turn(Lean(toss) - 7f * k, 0f, 1.57f * Over(u, land - .1f, land + .3f)), Vector3.one);
                });
                Cue(toss + land, () => Sfx.Play("anvil", .7f, .8f));

                // Light gathers where it appears.
                if (!calm) Part(t =>
                {
                    float u = (t - forge) / (tilt - .2f - forge); if (u <= 0f || u >= 1f) return; var at = Hold; g.brush.Spot(space.World(at + V(0f, .1f, 0f)), .42f, .42f, GoldInk, .8f * Mathf.Sin(u * Mathf.PI), EffectBrush.Form.Light);
                    for (int i = 0; i < 11; i++) { int n = i; float w = Mathf.Repeat(u * 1.7f + i * .09f, 1f); Band(8, s => { float r = .8f * (1f - w) * (1f - .3f * s) + .06f, a = n * 2.4f + w * 5f - s * .9f; return (at + V(Mathf.Cos(a) * r, Mathf.Sin(a * .7f + n) * r * .7f, Mathf.Sin(a) * r), .016f * (1f - s) + .002f, 1f - s); }, n % 2 == 0 ? GoldInk : GoldLight, Mathf.Sin(w * Mathf.PI) * (1f - u * .5f), .5f); }
                });
                // The gold falls from the lip onto the crown.
                Part(t =>
                {
                    float front = Mathf.Clamp01((t - pour + .02f) / .14f), back = Mathf.Clamp01((t - empty) / .2f); if (front <= 0f || back >= 1f) return;
                    var a = Lip(t); var b = Spot(loser.head) + V(0f, crown, 0f);
                    for (int layer = 0; layer < 2; layer++) Band(22, s => { float u = Lerp(back, front, s); var p = Vector3.Lerp(a, b, u); p.y = Lerp(a.y, b.y, u * u); p.x += .008f * Mathf.Sin(u * 19f - t * 38f); return (p, (.046f - .016f * u) * (layer == 0 ? 1f : .5f) * (1f + .16f * Mathf.Sin(u * 26f - t * 44f)), 1f); }, layer == 0 ? Hot : Glow, 1f, .25f);
                });
                Stream(pour + .1f, empty + .1f, 230f, t => spot("head", t) + V(Wob(.1f), crown * .9f, Wob(.1f)), _ => { float a = Dice() * TurnRound, far = .5f + 1.1f * Dice(); return V(Mathf.Cos(a) * far, .7f + 1.1f * Dice(), Mathf.Sin(a) * far); }, .3f, .013f, 0f, true);
                string[] drip = { "handL", "handR", "elbowL", "elbowR", "chest" }; Stream(pour + .35f, still + .2f, 90f, t => spot(drip[(int)(Dice() * 4.99f)], t) + V(Wob(.1f), -.04f, Wob(.1f)), _ => V(0f, -.1f, 0f), .3f, .012f, 0f, true);
                var pool = Mine(Toon(Palette.Hex("#f0921a"), 0f, 0f, Palette.Hex("#ff5a00"))); Pool(pool, V(hips.x - .04f, 0f, hips.z + .06f), new[] { (pour + .4f, .34f), (empty, .50f) }, .007f); Part(t => pool.SetColor("_EmissionColor", Palette.Hex("#ff5a00").linear * (.7f - .62f * Over(t, empty, still + 1.2f))));
                for (int i = 0; i < 6; i++) { float t = Lerp(pour + .1f, still, i / 5f); Smoke(t, spot("chest", t) + V(0f, .2f, 0f), (i % 2 == 0 ? Palette.Hex("#d9d2c6") : Palette.Hex("#5a4a42")).linear, 6, .30f, .35f, .95f, 1f, 51 + i, .2f, .55f); }
                Flash(still, chest, GoldLight, 1.3f, .24f); Smoke(still, chest, Color.Lerp(DustInk, GoldInk, .35f), 9, .4f, .7f, .4f, .7f, 58, .2f, .6f);
            }

            // ---- the hammer ----------------------------------------------------------------------------------

            void HammerIn()
            {
                var hammer = Thing("Hammer"); float at = data.keys[0] / 1000f; Color clean = Palette.Hex("#ffb327"), blood = Palette.Hex(molten ? "#c24a08" : "#6d0a0e"); var gold = Mine(Toon(clean, 0f, .5f, Palette.SpellGold * .3f)); var haft = Toon(Palette.Hex("#5a2f16"), 0f, .25f);
                Add(hammer, Plates.Tube(.025f, .021f, .98f, V(0f, -.22f, 0f), 10, 1), haft);
                var parts = new List<Mesh>(); foreach (float y in new[] { -.21f, .10f, .52f }) parts.Add(Plates.Tube(.031f, .031f, .05f, V(0f, y - .025f, 0f), 12, 1));
                Vector2[] Square(float w, float h) { float c = .22f * Mathf.Min(w, h), x = w / 2f, y = h / 2f; return new[] { new Vector2(-x + c, -y), new Vector2(x - c, -y), new Vector2(x, -y + c), new Vector2(x, y - c), new Vector2(x - c, y), new Vector2(-x + c, y), new Vector2(-x, y - c), new Vector2(-x, -y + c) }; }
                parts.Add(Set(Plates.Slab(Square(.21f, .21f), .25f, .02f, true), V(0f, .72f, 0f))); foreach (int s in new[] { -1, 1 }) parts.Add(Set(Plates.Slab(Square(.26f, .26f), .10f, .02f, true), V(0f, .72f, s * .165f)));
                foreach (int s in new[] { -1, 1 }) { var sun = Enumerable.Range(0, 24).Select(i => { float a = i * Mathf.PI / 12f, r = i % 2 == 0 ? .092f : .05f; return new Vector2(Mathf.Cos(a) * r, Mathf.Sin(a) * r); }).ToArray(); parts.Add(Set(Plates.Slab(sun, .03f, .008f, true), V(s * .105f, .72f, 0f), WebSpace.About(Mathf.PI / 2f, Vector3.up))); }
                parts.Add(Set(Cone(8), V(0f, .82f, 0f), null, V(.045f, .10f, .045f))); Add(hammer, Plates.Joined(parts.ToArray()), gold);
                Part(t =>
                {
                    hammer.gameObject.SetActive(t >= at); if (t < at) return; Wield(hammer, t, Hammer, calm ? 1f : Cube((t - at) / .2f));
                    gold.SetColor("_BaseColor", Color.Lerp(clean, blood, .42f * new[] { 0f, .6f, 1f, 1f }[blows.Count(b => t >= b)])); gold.SetColor("_EmissionColor", Palette.SpellGold.linear * (.3f + 1.2f * (1f - Over(t, at, at + .5f))));
                });
                Sample(at, by); Flash(at, Wield(null, at, Hammer), GoldLight, 1.7f, .26f);
            }

            /// <summary>What holds the hammer or the crucible: both keep the fists closed.</summary>
            protected override bool Armed(float t) => t >= forge && t < toss || base.Armed(t);

            // ---- blows ----------------------------------------------------------------------------------------

            static SolidBrush.Part shard;
            static SolidBrush.Part Shard => shard ??= new SolidBrush.Part(Plates.Tube(.6f, .6f, .16f, Vector3.down * .08f, 5, 1));
            static Material[] Gilt => new[] { "#ffb327", "#ffc648", "#d98a14" }.Select(c => Toon(Palette.Hex(c), 0f, .3f, Palette.Hex(c) * .15f)).ToArray();

            /// <summary>The raised forearms come off, out of the gold it spurts.</summary>
            void FirstBlow(float t, System.Func<string, float, Vector3> spot)
            {
                var goal = goals[0].goal; Stream(crack + .15f, t, 46f, _ => spot("chest", crack) + V(Wob(.24f), Wob(.5f), -.12f + Wob(.1f)), _ => V(0f, 0f, -.3f), .2f, .009f);
                foreach (string s in new[] { "L", "R" })
                {
                    Vector3 elbow = spot("elbow" + s, t - .03f), away = (spot("hand" + s, t - .03f) - elbow).normalized * 2.7f; string name = "elbow" + s;
                    Splash(t, elbow, 60f, V(0f, 1f, 1.5f), 1.5f, .015f); Stream(t + .02f, blows[1], 190f, now => spot(name, now), _ => away, .45f, .013f, 12f);
                }
                Flash(t, goal, GoldLight, 1.3f, .16f); Scatter(t, goal, .3f, Mathf.RoundToInt(26f * many), Shard, Gilt, 2f, 1.6f, V(0f, 0f, .9f), .055f, .6f, .14f, true); Smoke(t, goal, fluid.linear, 9, .3f, .45f, .2f, .45f, 61, .25f, .75f);
            }

            /// <summary>The statue goes to pieces.</summary>
            void SecondBlow(float t, Vector3 hips, Material red, Dismember.Fragment skull)
            {
                var goal = goals[1].goal; var flights = new List<Dismember.Throw>();
                foreach (var p in body.fragments)
                {
                    if (p == skull) continue;
                    float r0 = Dice(), r1 = Dice(), r2 = Dice(), r3 = Dice(); bool early = p.at < t - .01f, leg = p.piece is Piece.ShinL or Piece.ShinR or Piece.ThighL or Piece.ThighR; var off = p.from - goal; off = off.sqrMagnitude < 1e-4f ? Vector3.forward : off.normalized;
                    float s = p.piece is Piece.ArmL or Piece.ForearmL or Piece.ShinL or Piece.ThighL ? 1f : -1f;
                    var v = early ? V(s * .8f - .25f, 2.9f + .5f * r0, 1.5f + .5f * r1) : p.piece == Piece.Chest ? V(-.4f, 1.5f, 1.5f) : p.piece == Piece.Belly ? V(.2f, .6f, .8f) : leg ? Vector3.Scale(off, V(1.4f, 0f, 1.2f)) + V(s * .7f, .7f + .8f * r0, .4f * r1) : Vector3.Scale(off, V(1.6f, 1f, 1.2f)) + V(s * 1.1f, 1.7f + r0, .5f + r1);
                    var thrown = new Dismember.Throw(p, v, V(1f, (r2 - .5f) * .8f, (r3 - .5f) * .8f), ((leg ? 3f : 8f) + 4f * r2) * (r3 > .5f ? 1f : -1f)); flights.Add(thrown); float from = p.at, lands = thrown.Landed;
                    Stream(from + .02f, Mathf.Min(lands, from + .8f), 20f, now => thrown.At(now - from), _ => V(0f, .3f, 0f), .9f, .010f); Cue(lands, () => Sfx.Play("thud", .5f, 1.1f)); if (early) Cue(lands, () => Sfx.Play("gold", .4f, .8f));
                }
                Part(now => { foreach (var f in flights) f.Set(now); });
                float seat = space.World(hips).x; Part(now => g.Shock(now - t, seat, 1.3f, GoldLight, .3f)); Scatter(t, V(hips.x, .05f, hips.z), .3f, Mathf.RoundToInt(16f * many), Lump, new[] { Toon(Color.Lerp(Palette.StoneShadow, Palette.Stone, .22f), 0f, .1f) }, 1.6f, 2.2f, default, .07f, .6f);
                Splash(t, goal, 280f, V(0f, 1.9f, .7f), 2.9f, .020f, .3f); Flash(t, goal, GoldLight, 2.8f, .2f); Smoke(t, goal, fluid.linear, 24, .55f, 1.15f, .3f, .7f, 62, .8f, .75f);
                Scatter(t, goal, .4f, Mathf.RoundToInt(80f * many), Shard, Gilt, 2.7f, 2.4f, default, .075f, .7f, .14f, true); Scatter(t, goal, .3f, Mathf.RoundToInt(24f * (calm ? .6f : 1f)), g.coinPart, new[] { Gilt[0] }, 2.4f, 3f, default, .048f, .2f, .11f, true);
                Scatter(t, goal, .3f, Mathf.RoundToInt(38f * many), Lump, Meat(molten), 2.3f, 2.2f, default, .056f, .7f); Scatter(t, goal, .2f, 9, Rib, new[] { Bone }, 2f, 2.3f, default, .115f, .3f, .12f);
                Pool(red, V(hips.x - .12f, 0f, hips.z + .10f), new[] { (blows[0] + .3f, .22f), (t + .2f, .74f) }, .011f);
            }

            /// <summary>The head rolls in front of the boot.</summary>
            void Stomp(Dismember.Fragment skull, Material red)
            {
                Sample(stomp, by); var boot = Spot(winner.foot[1]); var aim = V(boot.x, 0f, boot.z + .10f); var crush = V(aim.x, .07f, aim.z); float arrive = burst + .62f;
                if (skull != null)
                {
                    var from = skull.from; float size = Mathf.Min(skull.reach * .82f, .17f); const float up = 2.3f; float land = (up + Mathf.Sqrt(up * up + 2f * G * Mathf.Max(.01f, from.y - size))) / G; var face = WebSpace.TurnYXZ(.25f, Mathf.PI / 2f, 0f);
                    Vector3 At(float t)
                    {
                        float u = t - burst, k = Mathf.Clamp01(u / (arrive - burst)); var p = Vector3.Lerp(from, aim, 1f - Mathf.Pow(1f - k, 1.4f)); p.x = Lerp(from.x, aim.x, Smooth(k)) - .42f * Mathf.Sin(k * Mathf.PI);
                        p.y = u < land ? from.y + up * u - G / 2f * u * u : size + .10f * Mathf.Abs(Mathf.Sin((u - land) * 14f)) * Mathf.Exp(-(u - land) * 7f); return p;
                    }
                    var squash = Thing("Kopf"); WebSpace.Put(squash, aim); skull.body.SetParent(squash, false);
                    Part(t =>
                    {
                        skull.body.gameObject.SetActive(t >= burst && t < stomp + .05f); if (t < burst) return;
                        float k = Mathf.Clamp01((t - burst) / (arrive - burst)), press = Mathf.Clamp01((t - stomp + .034f) / .05f);
                        squash.localScale = V(1f + .5f * press, 1f - .9f * press, 1f + .5f * press); skull.Put(At(t) - aim, WebSpace.About(-(1f - Mathf.Pow(1f - k, 1.4f)) * Mathf.PI * 4f, Vector3.right) * Quaternion.Slerp(Quaternion.identity, face, Over(k, .2f, 1f)));
                    });
                    Stream(burst + .02f, arrive, 40f, At, _ => V(0f, .3f, 0f), .8f, .010f); Cue(burst + land, () => Sfx.Play("thud", .5f, 1.3f));
                }
                Splash(stomp, crush, 190f, V(0f, 1f, .3f), 2.6f, .017f, .16f); Flash(stomp, crush, Color.white, 1.2f, .12f); Smoke(stomp, crush, fluid.linear, 12, .32f, .7f, .2f, .5f, 63, .3f, .75f);
                Scatter(stomp, crush, .12f, Mathf.RoundToInt(34f * many), Shard, Gilt, 1.9f, 1.5f, default, .055f, .6f, .14f, true); Scatter(stomp, crush, .1f, Mathf.RoundToInt(18f * many), Lump, molten ? Meat(true) : new[] { "#c98a86", "#8f1518", "#b23a34" }.Select(c => Toon(Palette.Hex(c), 0f, .4f)).ToArray(), 1.7f, 1.4f, default, .045f, .6f);
                var tooth = new SolidBrush.Part(Plates.Placed(Plates.Slab(Plates.Outline(-.3f, -.45f, .3f, -.45f, .3f, .45f, -.3f, .45f), .5f, .08f, true), Matrix4x4.identity)); Scatter(stomp, crush, .1f, 9, tooth, new[] { Toon(Palette.Hex("#fff6e2"), 0f, .3f) }, 1.9f, 1.7f, default, .022f, .2f, .3f);
                Pool(red, aim, new[] { (stomp, .16f), (stomp + .15f, .30f) }, .013f);
                // Both eyes get away.
                var white = Solid(Toon(Palette.Hex("#fffaf0"), 0f, .3f)); var iris = Solid(Toon(Palette.Hex("#1d2b3a"), 0f, .2f)); var ball = new SolidBrush.Part(Plates.Ball(Vector3.one * .026f, default, 12, 8)); var pupil = new SolidBrush.Part(Plates.Ball(V(.013f, .013f, .006f), V(0f, 0f, .0225f), 10, 6));
                foreach (var v in new[] { V(-1.15f, 1.7f, .55f), V(-.75f, 2.2f, 1f) })
                {
                    float land = (v.y + Mathf.Sqrt(v.y * v.y + 2f * G * (crush.y - .026f + .001f))) / G;
                    Part(t =>
                    {
                        float u = t - stomp; if (u < 0f) return; float k = Mathf.Min(u, land), after = Mathf.Max(0f, u - land), roll = .55f * (1f - Mathf.Exp(-2.2f * after)); var p = crush + V(v.x, 0f, v.z) * (k + roll); p.y = u < land ? crush.y + v.y * k - G / 2f * k * k : .026f;
                        var m = space.Matrix(p, WebSpace.About(9f * k + roll * v.magnitude / .026f * .3f, Vector3.Cross(Vector3.up, V(v.x, 0f, v.z)).normalized) * Quaternion.LookRotation(V(-1f, .2f, 0f)), Vector3.one); white.Add(ball, m); iris.Add(pupil, m);
                    });
                }
            }

            void Sounds()
            {
                float punch = data.contacts[0] / 1000f;
                Cue(punch, () => { Sfx.Play("punch", 1f, .9f); g.Shake(.45f); }); Cue(knees, () => Sfx.Play("thud", .7f, .9f)); Cue(forge, () => { Sfx.Play("gold", .8f, .6f); Sfx.Play("fire", .6f, .8f); }); Cue(pour, () => { Sfx.Play("splash", .8f, .7f); Sfx.Play("sizzle", 1f, .9f); }); Cue(pour + .55f, () => Sfx.Play("sizzle", .9f, .7f)); Cue(still, () => Sfx.Play("gold", 1f, .8f));
                Cue(crack, () => Sfx.Play("crack", .7f, 1.1f)); Cue(crack + .3f, () => Sfx.Play("crack", .6f, .9f)); Cue(data.keys[0] / 1000f, () => Sfx.Play("anvil", .8f, 1.1f));
                for (int i = 0; i < 2; i++) { int n = i; float b = blows[i]; Cue(b - .16f, () => Sfx.Play("whoosh", .9f, .75f)); Cue(b, () => { Sfx.Play("anvil", 1f, n == 0 ? 1f : .8f); Sfx.Play(n == 0 ? "crack" : "shatter", 1f, .9f); Sfx.Play("gore", .9f, .9f); if (n == 1) { Sfx.Play("burst", .9f, .8f); Sfx.Play("gold", .8f, 1.3f); } g.Shake(n == 0 ? .6f : 1.2f); }); }
                Cue(stomp, () => { Sfx.Play("thud", 1f, .7f); Sfx.Play("gore", 1f, .8f); Sfx.Play("crack", .9f, 1.1f); g.Shake(.6f); });
            }

            public override void Dispose() { coat.Off(); base.Dispose(); }
        }
    }
}

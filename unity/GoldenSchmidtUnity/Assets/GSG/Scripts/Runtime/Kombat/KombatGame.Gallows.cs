using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// "Galgen", fatality of the Schattenklan (web: src/three/gallowsFinish.ts): a gallows grows out of the shadow behind
    /// the loser, the noose takes him by the neck and hoists him, and the winner beats him with a spiked club like a piñata
    /// until he bursts. The head stays in the noose.
    /// </summary>
    public partial class KombatGame
    {
        /// <summary>A mesh from the arrays of a brush part, to be placed among others.</summary>
        static Mesh MeshOf(SolidBrush.Part p) { var m = new Mesh { name = "Teil", vertices = p.v, normals = p.n, triangles = p.t }; NeutralUv(m); m.RecalculateBounds(); return m; }
        /// <summary>A part of a ring: ribs, handles.</summary>
        static Mesh Arc(float radius, float tube, float angle, int parts = 9, int sides = 6)
        {
            var v = new List<Vector3>(); var t = new List<int>();
            for (int i = 0; i <= parts; i++) for (int k = 0; k < sides; k++) { float a = angle * i / parts, b = k * Mathf.PI * 2f / sides, r = radius + tube * Mathf.Cos(b); v.Add(new Vector3(Mathf.Cos(a) * r, Mathf.Sin(a) * r, tube * Mathf.Sin(b))); }
            for (int i = 0; i < parts; i++) for (int k = 0; k < sides; k++) { int a = i * sides + k, b = i * sides + (k + 1) % sides; t.AddRange(new[] { a, a + sides, b, b, a + sides, b + sides }); }
            for (int k = 1; k + 1 < sides; k++) t.AddRange(new[] { 0, k, k + 1, parts * sides, parts * sides + k + 1, parts * sides + k });
            var m = new Mesh { name = "Bogen", vertices = v.ToArray(), triangles = t.ToArray() }; NeutralUv(m); m.RecalculateNormals(); m.RecalculateBounds(); return m;
        }
        /// <summary>A box with cuts along its longer sides, its corners a little off: hewn wood.</summary>
        static Mesh Hewn(float w, float h, float d, float off, int seed)
        {
            var size = new Vector3(w, h, d); var v = new List<Vector3>(); var t = new List<int>(); int[] cuts = { 1, Mathf.Max(1, Mathf.RoundToInt(h / .3f)), Mathf.Max(1, Mathf.RoundToInt(d / .3f)) };
            for (int axis = 0; axis < 3; axis++)
                foreach (int side in new[] { -1, 1 })
                {
                    int a = (axis + 1) % 3, b = (axis + 2) % 3, first = v.Count, na = cuts[a], nb = cuts[b];
                    for (int i = 0; i <= na; i++) for (int k = 0; k <= nb; k++) { var p = Vector3.zero; p[axis] = side * size[axis] / 2f; p[a] = (i / (float)na - .5f) * size[a]; p[b] = (k / (float)nb - .5f) * size[b]; v.Add(p); }
                    for (int i = 0; i < na; i++) for (int k = 0; k < nb; k++) { int p = first + i * (nb + 1) + k, q = p + nb + 1; t.AddRange(side > 0 ? new[] { p, q, p + 1, q, q + 1, p + 1 } : new[] { p, p + 1, q, q, p + 1, q + 1 }); }
                }
            return Plates.Chipped(new Mesh { vertices = v.ToArray(), triangles = t.ToArray() }, off, seed);
        }

        sealed class GallowsScene : FinishScene
        {
            const float Lift = .45f, Long = .52f;
            Vector3 stand, hook, local, neck; Quaternion turn = Quaternion.identity; float shift; bool fitted;
            readonly float noose, hoist, sink, emerge, burst, end;

            public GallowsScene(KombatGame game, SceneData scene, View attacker, View victim, Dismember torn) : base(game, scene, attacker, victim, torn)
            {
                noose = data.Sec("noose"); hoist = data.Sec("hoist"); sink = data.Sec("sink"); emerge = data.Sec("emerge"); burst = data.Sec("burst"); end = data.Sec("end");
            }
            public override (float, float, float, float, float) Shot => (sink * 1000f, emerge * 1000f + 500f, .10f, 3.6f, 6.2f);

            // ---- the body at the rope -----------------------------------------------------------------------

            /// <summary>Swing of the rope away from the winner (radians); the first blow leaves the resting body at full speed.</summary>
            float Angle(float t)
            {
                float ms = t * 1000f; var s = data.swing; if (ms <= s[0].ms) return 0f; int i = 0; while (i + 2 < s.Length && s[i + 1].ms <= ms) i++;
                var (from, to) = (s[i], s[i + 1]); float u = Mathf.Clamp01((ms - from.ms) / (to.ms - from.ms));
                float k = from.turn && to.turn ? (1f - Mathf.Cos(u * Mathf.PI)) / 2f : to.turn ? Mathf.Sin(u * Mathf.PI / 2f) : from.turn ? 1f - Mathf.Cos(u * Mathf.PI / 2f) : u;
                return Mathf.Deg2Rad * Lerp(from.deg, to.deg, k) * (calm ? .5f : 1f);
            }
            /// <summary>End of the rope with nobody else pulling.</summary>
            Vector3 RopeAt(float t) { float w = Angle(t); return V(0f, hook.y - Long * Mathf.Cos(w), hook.z + Long * Mathf.Sin(w)); }

            protected override void Hang(float t)
            {
                if (!fitted || !loser.neck) return;
                if (t < hoist) { turn = Quaternion.identity; neck = space.Back(loser.neck.TransformPoint(local)); return; }
                var feet = FeetOn(t); float w = Angle(t), far = Long + Lift - feet.y, k = Over(t, hoist, hoist + .16f), round = (calm ? .4f : 1f) * .22f * Mathf.Sin((t - hoist) * 1.7f) * Over(t, hoist, hoist + 1f);
                turn = WebSpace.About(-Angle(t - .035f) * 1.12f, Vector3.right) * WebSpace.About(round, Vector3.up);
                Put(on, feet, turn * Round); var now = space.Back(loser.neck.TransformPoint(local)); Put(on, feet - (now - V(0f, hook.y - far * Mathf.Cos(w), hook.z + far * Mathf.Sin(w))) * k, turn * Round);
                neck = space.Back(loser.neck.TransformPoint(local));
            }
            protected override float Way(float t) => t < emerge ? away : shift;

            protected override void Fit()
            {
                Sample(noose, on); stand = Vector3.Lerp(Spot(loser.neck), Spot(loser.head), .42f); local = loser.neck ? loser.neck.InverseTransformPoint(space.World(stand)) : Vector3.zero; hook = V(0f, stand.y + Lift + Long, stand.z); fitted = true;
                float sum = 0f; float[] at = { .35f, .15f, .8f, .45f };
                for (int i = 0; i < data.blows.Length; i++)
                {
                    float t = data.blows[i] / 1000f; Sample(t); var goal = Vector3.Lerp(Spot(loser.hips), Spot(loser.chest), at[i]); var grip = Grip(Both(t));
                    sum += goal.z - .10f - (grip.z - shift) - Mathf.Sqrt(Mathf.Max(.1f, Club * Club - (goal.y - grip.y) * (goal.y - grip.y))); goals.Add((t, goal - V(0f, 0f, .04f)));
                }
                shift = sum / data.blows.Length;
            }

            // ---- the scene -----------------------------------------------------------------------------------

            protected override void Build()
            {
                body.Freeze(space, t => Sample(t, on)); float[] blows = data.blows.Select(b => b / 1000f).ToArray();
                var red = Toon(molten ? Palette.Hex("#e0600c") : Palette.Hex("#7d0a10"), 0f, 0f, molten ? Palette.Hex("#8a2a00") : (Color?)null); var skull = body.fragments.Find(f => f.piece == Piece.Head);
                Frame(blows, skull); Shadow(); Weapon(blows); var record = Bleed(blows, red); Guts(blows, record); Flights(blows); Head(skull); Burst(red);
                Sweep(Club, .13f, Violet, VioletLight, 13, .13f, .09f);
                Sounds(blows);
            }

            /// <summary>Post, arm, brace and feet, crooked and bound with iron; the rope and its noose. It leans a little out of the picture plane, so the body swings past the post.</summary>
            void Frame(float[] blows, Dismember.Fragment skull)
            {
                float high = hook.y, rise = data.Sec("rise"), up = data.Sec("stand"); const float back = 1.06f; var frame = Thing("Galgen"); var wood = Own(Glowing(Palette.Hex("#4b3436"), Palette.SpellViolet, 2.6f, .1f, .5f, true)); var iron = Toon(Palette.Hex("#3d3750"), 0f, .45f);
                int seed = 0; Mesh Beam(float w, float h, float d, float x, float y, float z, float tilt = 0f, float off = .018f) => Set(Hewn(w, h, d, off, ++seed), V(x, y, z), WebSpace.About(tilt, Vector3.right));
                Add(frame, Plates.Joined(Beam(.15f, high + .16f, .15f, 0f, (high + .16f) / 2f, back, -.012f), Beam(.12f, .13f, 1.52f, 0f, high + .07f, .50f, .012f), Beam(.09f, .09f, .86f, 0f, high - .26f, .78f, .82f), Beam(.72f, .10f, .13f, 0f, .05f, back), Beam(.12f, .10f, .80f, 0f, .05f, back - .05f), Beam(.08f, .40f, .08f, 0f, .20f, back - .24f, .72f)), wood);
                Mesh Horn(float x, float y, float z, float a, float b) => Set(Cone(6), V(x, y, z), WebSpace.Turn(a, 0f, b), V(.045f, .26f, .045f));
                Add(frame, Plates.Joined(Beam(.17f, .05f, .17f, 0f, high - .02f, back, 0f, .004f), Beam(.17f, .05f, .17f, 0f, .30f, back, 0f, .004f), Beam(.17f, .05f, .17f, 0f, 1.25f, back, 0f, .004f), Beam(.14f, .15f, .05f, 0f, high + .07f, -.02f, 0f, .004f), Beam(.14f, .15f, .05f, 0f, high + .07f, -.20f, 0f, .004f),
                    Horn(0f, high + .10f, -.26f, -1.75f, 0f), Horn(0f, high + .13f, back, .1f, 0f), Horn(.05f, high + .10f, .62f, .25f, -.2f), Horn(-.04f, high + .10f, .16f, -.2f, .2f), Set(Torus(.045f, .012f, 18, 8), V(0f, high - .02f, 0f), WebSpace.About(Mathf.PI / 2f, Vector3.forward))), iron);
                // Strands of rope, each turned against the last, so it looks laid.
                var strand = new SolidBrush.Part(Set(Plates.Joined(Plates.Tube(.40f, .62f, .30f, V(0f, -1.1f, 0f), 6, 1), Plates.Tube(.62f, .62f, 1.6f, V(0f, -.8f, 0f), 6, 1), Plates.Tube(.62f, .40f, .30f, V(0f, .8f, 0f), 6, 1)), V(.25f, 0f, 0f), WebSpace.About(.62f, Vector3.forward))); var hemp = Toon(Palette.Hex("#b08a56"), 0f, .2f); var rope = Solid(hemp);
                var run = Enumerable.Range(0, 61).Select(i => { float s = i / 60f, far = s * (back + high - 1.25f); return WebSpace.Flip(far < back ? V(0f, high - .01f + .02f * Mathf.Sin(s * 40f), far) : V(-.085f, high - (far - back), back - .03f)); }).ToList(); var laid = MeshOf(strand); var tied = new List<CombineInstance>(); Links(run, _ => .013f, 2.1f, 0f, m => tied.Add(new CombineInstance { mesh = laid, transform = m }));
                var tail = new Mesh { name = "Seil" }; tail.CombineMeshes(tied.ToArray()); Destroy(laid); Add(frame, tail, hemp);
                Part(t =>
                {
                    float u = Mathf.Clamp01((t - rise) / (up - rise)), grown = u < .72f ? .86f * Cube(u / .72f) : Lerp(.86f, 1f, Over(u, .72f, .9f)) + .02f * Mathf.Sin((u - .9f) * 30f) * Over(u, .88f, .9f) * (1f - u) * 10f, shake = calm || u <= 0f || u >= 1f ? 0f : .012f * (1f - u);
                    // Every blow goes through the wood.
                    float last = blows.LastOrDefault(b => t >= b), jolt = last <= 0f || calm ? 0f : Mathf.Exp(-(t - last) * 7f) * Mathf.Sin((t - last) * 46f);
                    frame.gameObject.SetActive(t >= rise); WebSpace.Put(frame, V(shake * Mathf.Sin(t * 90f), -(high + .45f) * (1f - (calm ? (u > 0f ? 1f : 0f) : grown)), hook.z), WebSpace.Turn(.010f * jolt, .30f, 0f), Vector3.one);
                    wood.SetFloat("_Heat", .35f + 1.6f * (1f - Over(t, up, up + .5f)) + .9f * Mathf.Abs(jolt));
                });

                float wide = Mathf.Clamp((body.Wide(Piece.Head, Piece.Chest) is > 0f and var w0 ? w0 : .07f) * 1.18f, .055f, .13f), open = Mathf.Clamp((skull?.reach ?? .2f) * 1.12f, .17f, .30f), drop = noose - .42f, crown = skull != null ? skull.reach * 2f : .4f; var knot = new SolidBrush.Part(Torus(1f, .42f, 14, 6));
                Part(t =>
                {
                    if (t < up - .1f) return;
                    // It comes down over the head, closes, and from then on goes where the neck goes.
                    float down = Over(t, drop, noose - .06f), shut = Over(t, noose - .07f, noose), r = Lerp(open, wide, shut), steep = .62f * shut; var center = t < burst ? neck : RopeAt(t); var q = t < burst ? turn : WebSpace.About(-Angle(t - .03f) * 1.1f, Vector3.right);
                    if (down < 1f) { center = Vector3.Lerp(center, V(0f, hook.y - .20f, hook.z), 1f - down); if (down < .75f) center.y = Mathf.Max(center.y, neck.y + crown * .8f * (1f - down / .75f)); }
                    Vector3 side = q * Vector3.right, behind = q * Vector3.forward, above = q * Vector3.up;
                    Chain(rope, strand, 26, s => { float a = s * TurnRound + Mathf.PI / 2f; return center + side * (Mathf.Cos(a) * r) + (behind + above * steep) * (Mathf.Sin(a) * r); }, _ => .0135f, 2.1f);
                    var tie = center + behind * r + above * (r * steep + .01f); var at = (hook - tie).normalized;
                    Chain(rope, knot, 6, s => tie + at * (.13f * s), _ => .024f, 0f, .55f); Chain(rope, strand, 34, s => Vector3.Lerp(tie, hook, s), _ => .0135f, 2.1f);
                });
            }

            /// <summary>Shadow on the ground: from his hands over to the gallows, and the two pools he goes through.</summary>
            void Shadow()
            {
                float rise = data.Sec("rise"), up = data.Sec("stand"), start = Feet(0f).z, rose = Feet(emerge + .4f).z; var rolls = Enumerable.Range(0, 16).Select(_ => (late: Dice(), x: Dice(), far: Dice())).ToArray();
                void Disc(float t, float z, float x, float r, float k)
                {
                    if (k <= .01f) return; float wobble = calm ? 0f : .04f * Mathf.Sin(t * 9f); var p = space.World(V(x, .020f, z)); Vector3 far = space.Way(V(0f, 0f, 1f)), near = space.Way(V(-1f, 0f, 0f));
                    g.brush.Ring(p, far * (r * k * (1f + wobble)), near * (r * k * (1f - wobble) * .8f), 0f, Violet, .55f, .6f); g.brush.Ring(p + Vector3.up * .004f, far * (r * k * .86f), near * (r * k * .7f), 0f, ShadowInk, .97f, .25f);
                }
                Part(t =>
                {
                    Disc(t, start, 0f, .50f, Over(t, sink - .25f, sink) * (1f - Over(t, emerge - .02f, emerge + .3f))); Disc(t, hook.z + 1.02f, .30f, .62f, Over(t, rise - .05f, rise + .25f) * (1f - .35f * Over(t, up, up + .6f))); Disc(t, hook.z, 0f, .52f, Over(t, rise + .1f, rise + .5f) * (1f - Over(t, 3.4f, 4.2f)));
                    Disc(t, rose, 0f, .52f, Over(t, emerge - .28f, emerge) * (1f - Over(t, emerge + .45f, emerge + .9f)));
                    // Cracks of shadow that run ahead over the floor.
                    float u = Mathf.Clamp01((t - rise + .12f) / .30f), off = 1f - Over(t, up - .1f, up + .5f);
                    if (u > 0f && off > .01f) for (int k = -1; k <= 1; k++) { int n = k; Band(14, s => { float v = s * u; return (V(n * .10f + .06f * Mathf.Sin(v * 17f + n * 2f) + .16f * v, .022f, Lerp(start + .35f, hook.z + .9f, v)), (.05f + .035f * Mathf.Sin(v * 31f + n)) * (n != 0 ? .6f : 1f) * (1f - .5f * s), Mathf.Min(1f, s * 6f)); }, n != 0 ? Violet : ShadowInk, .9f * off, .4f, true); }
                    // Wisps climb up the wood while it grows.
                    float grow = Over(t, rise, rise + .1f) * (1f - Over(t, up, up + .5f)); if (grow <= .01f || calm) return;
                    for (int i = 0; i < rolls.Length; i++) { var (late, x, far) = rolls[i]; int n = i; float w = Mathf.Repeat(t * 1.6f + late, 1f), z = hook.z + 1f + (x - .5f) * .5f; Band(6, s => (V(.30f + .16f * Mathf.Sin(n + w * 7f + s * 2f), Mathf.Max(.01f, 1.9f * w - .35f * s * (1f + far)), z + .06f * Mathf.Sin(w * 9f + s * 3f + n)), .035f * (1f - s) * (1f - w) + .002f, 1f - s), i % 3 != 0 ? ShadowMid : VioletLight, grow * (1f - w) * .9f, .6f); }
                });
                Smoke(rise, V(.3f, .1f, hook.z + 1f), ShadowMid, 16, .5f, .7f, .5f, .9f, 32, 0f, .8f); Smoke(sink + .1f, V(0f, .25f, start), ShadowMid, 16, .42f, .4f, .8f, .6f, 33); Smoke(emerge, V(0f, .2f, rose), ShadowMid, 16, .44f, .45f, .9f, .6f, 34); Smoke(noose - .01f, V(0f, hook.y - .3f, hook.z), ShadowMid, 7, .2f, .3f, .2f, .4f, 35);
            }

            /// <summary>The club grows out of the shadow in his hand and does not stay clean.</summary>
            void Weapon(float[] blows)
            {
                var club = Thing("Keule"); float at = data.Sec("club"); Color clean = Palette.Hex("#3a2836"), gore = Palette.Hex(molten ? "#c24a08" : "#6d0a0e"), bright = Palette.Hex("#4a4068"); var core = Mine(Toon(clean, 0f, .25f, Palette.Hex("#2a0d4a") * .2f)); var spikes = Mine(Toon(bright, 0f, .45f));
                Add(club, Lathe(new[] { V2(0f, -.17f), V2(.030f, -.165f), V2(.034f, -.13f), V2(.021f, -.10f), V2(.021f, .20f), V2(.030f, .34f), V2(.058f, .44f), V2(.086f, .56f), V2(.098f, .68f), V2(.092f, .80f), V2(.066f, .88f), V2(0f, .90f) }, 18), core);
                Add(club, Plates.Tube(.027f, .027f, .24f, V(0f, -.10f, 0f), 12, 1), Toon(Palette.Hex("#2c1c26"), 0f, .2f)); Add(club, Plates.Joined(Set(Torus(.068f, .012f, 22, 6), V(0f, .46f, 0f)), Set(Torus(.075f, .012f, 22, 6), V(0f, .86f, 0f))), Toon(Palette.Hex("#4a4068"), 0f, .45f));
                var thorns = new List<Mesh>(); Mesh Thorn(Vector3 p, Vector3 d, float s) => Set(Cone(6), p - d * (.0475f * s), Quaternion.FromToRotation(Vector3.up, d), V(.019f, .095f, .019f) * s);
                for (int i = 0; i < 21; i++) { int row = i / 7; float a = (i % 7 + row * .5f) / 7f * TurnRound, r = new[] { .105f, .125f, .118f }[row]; thorns.Add(Thorn(V(Mathf.Cos(a) * r, .55f + row * .12f, Mathf.Sin(a) * r), V(Mathf.Cos(a), row == 2 ? .25f : 0f, Mathf.Sin(a)).normalized, 1f)); }
                thorns.Add(Thorn(V(0f, .93f, 0f), Vector3.up, 1.2f)); Add(club, Plates.Joined(thorns.ToArray()), spikes);
                Part(t =>
                {
                    club.gameObject.SetActive(t >= at); if (t < at) return; Wield(club, t, Club, calm ? 1f : Cube((t - at) / .22f));
                    float dirt = new[] { 0f, .45f, .7f, .85f, 1f }[blows.Count(b => t >= b)]; core.SetColor("_BaseColor", Color.Lerp(clean, gore, dirt * .9f)); core.SetColor("_EmissionColor", Palette.Hex("#2a0d4a").linear * (.2f * (1f - dirt))); spikes.SetColor("_BaseColor", Color.Lerp(bright, gore, dirt * .7f));
                });
            }
            static Vector2 V2(float x, float y) => new(x, y);

            /// <summary>Where he bleeds, taken once over the whole scene; blows, wounds, stumps.</summary>
            System.Func<string, float, Vector3> Bleed(float[] blows, Material red)
            {
                var spot = Record(noose, burst, ("knee", loser.calf[1]), ("shin", loser.foot[1]), ("elbow", loser.lowerArm[0]), ("wrist", loser.hand[0]), ("belly", loser.hips), ("chest", loser.chest), ("head", loser.head)); var ink = fluid.linear;
                Vector3[] off = { V(0f, 1.6f, 2.4f), V(-.4f, 1.2f, 2.8f), V(0f, 2.2f, 2.6f), V(0f, 2.6f, 2.2f) };
                for (int i = 0; i < goals.Count; i++)
                {
                    var (t, goal) = goals[i]; var front = goal + V(-.06f, 0f, -.08f); if (i < 3) { Splash(t, front, new[] { 46f, 70f, 80f }[i], off[i], 1.7f, .017f); Splash(t, spot("head", t), new[] { 14f, 10f, 16f }[i], V(-.5f, .8f, -1.2f), .8f, .010f); }
                    Flash(t, front, Color.white, new[] { .8f, .9f, 1f, 1.9f }[i], .12f); Smoke(t, front, ink, new[] { 7, 9, 10, 26 }[i], new[] { .22f, .26f, .3f, .62f }[i], new[] { .35f, .4f, .45f, 1.25f }[i], .2f, new[] { .4f, .4f, .45f, .75f }[i], 41 + i, new[] { .2f, .25f, .3f, .9f }[i], .75f);
                }
                // What the spikes leave on him.
                var raw = Toon(Palette.Hex(molten ? "#d8560a" : "#7a0d10"), 0f, .4f, molten ? Palette.Molten * .5f : Palette.Hex("#2a0203") * .5f); Vector3 Front(int i, float up = 0f) => goals[i].goal + V(0f, up, 0f); float T(int i) => goals[i].t;
                Wounds(body, new[] { loser.hips, loser.chest, loser.chest ? loser.chest.parent : null, loser.head }, raw, burst, (T(0), Front(0), .040f, 9, .13f), (T(0), spot("head", T(0)) + V(0f, .06f, 0f), .022f, 3, .035f), (T(1), Front(1, .06f), .050f, 8, .14f), (T(1), spot("head", T(1)) + V(0f, .10f, 0f), .026f, 5, .06f), (T(2), Front(2), .055f, 12, .15f), (T(2), spot("belly", T(2)) + V(0f, .10f, 0f), .095f, 5, .08f));
                // The stumps: a jet with every beat of the heart, then a drip.
                System.Func<float, Vector3> Limb(string a, string b, float power) => t => (spot(b, t) - spot(a, t)).normalized * power + V(0f, .3f, 0f);
                Stream(blows[1], burst, 210f, t => spot("knee", t), Limb("knee", "shin", 1.5f), .5f, .012f, 13f); Stream(blows[2], burst, 170f, t => spot("elbow", t), Limb("elbow", "wrist", 1.7f), .5f, .012f, 13f);
                Pool(red, V(-.05f, 0f, hook.z + .15f), new[] { (blows[1] + .25f, .10f), (blows[2] + .2f, .20f), (burst + .25f, .72f) }, .010f); Pool(red, V(-.55f, 0f, hook.z + .85f), new[] { (burst + .45f, .30f) }, .008f); Pool(red, V(.35f, 0f, hook.z - .45f), new[] { (burst + .5f, .22f) }, .008f);
                return spot;
            }

            /// <summary>What the third blow lets out hangs down and swings behind.</summary>
            void Guts(float[] blows, System.Func<string, float, Vector3> spot)
            {
                const int links = 44; float at = blows[2]; var bowel = Solid(Toon(Palette.Hex(molten ? "#f08a2c" : "#c9675f"), 0f, .5f, molten ? Palette.Molten * .4f : Palette.Hex("#2a0506") * .4f)); var bean = new SolidBrush.Part(Plates.Ball(Vector3.one * .62f, default, 8, 5));
                Vector3 Dangle(float t, float s) { float late = Mathf.Max(at, Mathf.Min(burst, t) - .16f * s), far = .62f * Cube((Mathf.Min(t, burst) - at) / .5f); return spot("belly", late) + About(-Angle(late), V(-.10f + .055f * Mathf.Sin(s * 23f), .06f - far * s, -.09f + .06f * Mathf.Cos(s * 19f))); }
                var fell = Enumerable.Range(0, links + 1).Select(i => Dangle(burst - .001f, i / (float)links)).ToArray(); var heap = fell.Select(_ => (Dice(), Dice())).ToArray();
                Part(t =>
                {
                    if (t < at) return;
                    Chain(bowel, bean, links, s =>
                    {
                        if (t < burst) return Dangle(t, s); int i = Mathf.RoundToInt(s * links); float u = t - burst, k = Mathf.Min(1f, u / .6f); var p = fell[i];
                        p.x += (-.32f + .22f * Mathf.Sin(s * 14f)) * k + .02f * heap[i].Item1; p.z += (.42f + .26f * Mathf.Cos(s * 14f)) * k; p.y = Mathf.Max(.024f + .025f * heap[i].Item2, fell[i].y + 1.1f * u - 4.9f * u * u); return p;
                    }, s => .036f * (.85f + .3f * Mathf.Abs(Mathf.Sin(s * 60f))) * Mathf.Min(1f, (t - at) * 12f), .6f);
                });
                Stream(at, burst, 90f, t => Dangle(t, Dice()), _ => V(0f, -.2f, 0f), .3f, .010f);
            }

            void Flights(float[] blows)
            {
                var flights = new List<Dismember.Throw>();
                foreach (var p in body.fragments)
                {
                    if (p.piece == Piece.Head) continue;
                    float r0 = Dice(), r1 = Dice(), r2 = Dice(), r3 = Dice(), r4 = Dice(), r5 = Dice(); bool last = p.at >= burst - .01f, heavy = p.piece is Piece.Chest or Piece.Belly; var off = p.from - goals[3].goal; off = off.sqrMagnitude < 1e-4f ? Vector3.up : off.normalized;
                    var v = p.piece == Piece.ShinR ? V(-.55f, 2.5f, 1.9f) : p.piece == Piece.ForearmL ? V(-.35f, 3.3f, 1.5f) : p.piece == Piece.Chest ? V(-1f, 1.5f, 1.5f) : p.piece == Piece.Belly ? V(-.55f, .9f, .55f) : Vector3.Scale(off, V(1.8f, 1.7f, 1.5f)) + V((r0 - .5f) * 1.4f - .3f, 1.5f + 1.6f * r1, .55f + .7f * (r2 - .4f));
                    var thrown = new Dismember.Throw(p, v, V(1f, (r3 - .5f) * .8f, (r4 - .5f) * .8f), (heavy ? 4f : 8f + 6f * r5) * (r3 > .3f ? 1f : -1f)); flights.Add(thrown); float from = p.at, lands = thrown.Landed;
                    Stream(from + .02f, Mathf.Min(lands, from + .8f), last ? 16f : 26f, t => thrown.At(t - from), _ => V(0f, .3f, 0f), .9f, .010f); var ground = thrown.At(lands - from); ground.y = .05f; Splash(lands, ground, 9f, V(0f, .9f, 0f), .9f, .010f); Cue(lands, () => Sfx.Play("thud", .45f, 1.2f));
                }
                Part(t => { foreach (var f in flights) f.Set(t); });
            }

            /// <summary>The head keeps hanging, and what is left of the spine under it.</summary>
            void Head(Dismember.Fragment skull)
            {
                if (skull == null) return;
                Sample(burst, on); var hung = neck; Quaternion Swung(float t) => WebSpace.About(-Angle(t - .03f) * 1.1f, Vector3.right); var before = Quaternion.Inverse(Swung(burst));
                Mesh Spur(float r, float far, Vector3 p, Quaternion q) => Set(Set(Cone(5), V(0f, -far / 2f, 0f), null, V(r, far, r)), p, q);
                var vertebra = new SolidBrush.Part(Plates.Joined(Plates.Tube(.56f, .5f, .62f, V(0f, -.31f, 0f), 10, 1), Spur(.2f, .8f, V(0f, -.05f, .62f), WebSpace.About(1.9f, Vector3.right)), Spur(.16f, .6f, V(-.56f, 0f, .1f), WebSpace.About(1.75f, Vector3.forward)), Spur(.16f, .6f, V(.56f, 0f, .1f), WebSpace.About(-1.75f, Vector3.forward))));
                var ivory = Solid(Toon(Palette.Hex(molten ? "#ffc070" : "#e9c9ae"), 0f, .2f, molten ? Palette.Molten * .3f : Palette.Hex("#3a0506") * .3f));
                Vector3 Spine(float t, float s) { float w = Angle(t - .03f - .13f * s) * (1f + .9f * s), far = .36f * s; return RopeAt(t) + V(0f, -.02f - far * Mathf.Cos(w), far * Mathf.Sin(w) + .02f); }
                Part(t =>
                {
                    if (t < burst) return; var q = Swung(t) * before; skull.Put(RopeAt(t) + q * (skull.from - hung), q);
                    Chain(ivory, vertebra, 9, s => Spine(t, s), s => .052f * (1f - .42f * s), 0f, 1.02f);
                });
                Stream(burst + .02f, end + .6f, 120f, t => Spine(Mathf.Min(t, end), .55f + .45f * Dice()), _ => V(0f, -.3f, 0f), .35f, .010f);
            }

            /// <summary>The piñata bursts: blood, flesh, ribs, and a few sweets.</summary>
            void Burst(Material red)
            {
                var heart = goals[3].goal; Splash(burst, heart, 330f, V(0f, 1.7f, .9f), 3.1f, .021f, .3f); Splash(burst, heart, 60f, V(-1.6f, 1.2f, -.6f), 1.6f, .016f, .3f);
                Scatter(burst, heart, .3f, Mathf.RoundToInt(46f * many), Lump, Meat(molten), 2.4f, 2.4f, V(0f, .2f, .5f), .058f, .7f); Scatter(burst, heart, .2f, 10, Rib, new[] { Bone }, 2.1f, 2.6f, V(-.2f, 0f, .4f), .12f, .3f, .12f);
                var sweet = new SolidBrush.Part(Plates.Joined(Plates.Ball(V(.5f, .4f, .4f), default, 10, 6), Set(Cone(8), V(-.93f, 0f, 0f), WebSpace.About(-Mathf.PI / 2f, Vector3.forward), V(.42f, .5f, .42f)), Set(Cone(8), V(.93f, 0f, 0f), WebSpace.About(Mathf.PI / 2f, Vector3.forward), V(.42f, .5f, .42f))));
                Scatter(burst, heart, .3f, Mathf.RoundToInt(30f * (calm ? .6f : 1f)), sweet, new[] { "#ff4f8b", "#35c6ff", "#ffd43a", "#6be05a", "#ff7a2a" }.Select(c => Toon(Palette.Hex(c), 0f, .4f)).ToArray(), 2.3f, 3.4f, V(-.5f, 0f, .1f), .075f, .2f, .42f, true);
            }

            void Sounds(float[] blows)
            {
                float rise = data.Sec("rise"), up = data.Sec("stand");
                Cue(rise, () => { Sfx.Play("rumble", .9f, .8f); g.Shake(.3f); }); Cue(rise + .1f, () => Sfx.Play("ink", .7f, .8f)); Cue(up - .12f, () => { Sfx.Play("thud", .9f, .7f); g.Shake(.35f); }); Cue(noose - .4f, () => Sfx.Play("whoosh", .5f, 1.2f)); Cue(noose - .02f, () => Sfx.Play("grab", 1f, .9f)); Cue(hoist + .05f, () => Sfx.Play("heave", .8f, .8f));
                Cue(sink, () => Sfx.Play("vanish", .9f, .9f)); Cue(emerge, () => Sfx.Play("vanish", .8f, 1.2f)); Cue(data.Sec("club"), () => Sfx.Play("blade", .6f, .7f));
                for (int i = 0; i < blows.Length; i++)
                {
                    int n = i; float b = blows[i]; Cue(b - .16f, () => Sfx.Play("whoosh", .8f, .8f - .05f * n));
                    Cue(b, () => { Sfx.Play("punch", 1f, .8f); Sfx.Play("gore", n == 3 ? 1f : .8f, 1f - .08f * n); if (n is 1 or 2) Sfx.Play("crack", .9f, .9f); if (n == 3) { Sfx.Play("burst", 1f, .9f); Sfx.Play("splash", 1f, .7f); } g.Shake(n == 3 ? 1.2f : .6f); });
                }
            }
        }

        // ---- what comes out of a body --------------------------------------------------------------------

        static SolidBrush.Part lumpPart, ribPart;
        static SolidBrush.Part Lump => lumpPart ??= new SolidBrush.Part(Plates.Placed(Ico(), Matrix4x4.Scale(Vector3.one * .6f)));
        static SolidBrush.Part Rib => ribPart ??= new SolidBrush.Part(Arc(.9f, .09f, 2.1f));
        static Material Bone => Toon(Palette.Hex("#efdfc2"), 0f, .2f);
        static Material[] Meat(bool molten) => (molten ? new[] { "#ff7a10", "#c94c08", "#ffa030" } : new[] { "#8f1518", "#b23a34", "#5e0d10", "#c45a50" }).Select(c => Toon(Palette.Hex(c), 0f, .4f, molten ? Palette.Hex(c) * .6f : (Color?)null)).ToArray();
    }
}

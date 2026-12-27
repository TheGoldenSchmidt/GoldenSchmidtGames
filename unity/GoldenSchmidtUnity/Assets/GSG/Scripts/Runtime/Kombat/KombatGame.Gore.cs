using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;
using Object = UnityEngine.Object;

namespace GSG.Kombat
{
    /// <summary>
    /// What the big fatalities share (web: src/three/gore.ts): solid bits that fly, bounce and stay, pools that spread,
    /// chains of links, a weapon in the hands that surely lands where it should. Places are in the numbers of the web view
    /// (<see cref="WebSpace"/>), times in seconds of the scene; everything is a function of the time.
    /// </summary>
    public partial class KombatGame
    {
        abstract class GoreScene
        {
            const float G = 9.81f;
            protected const float TurnRound = Mathf.PI * 2f;
            /// <summary>From the grip to the middle of the head: shadow club, golden hammer (m).</summary>
            protected const float Club = .66f, Hammer = .72f;

            protected readonly KombatGame g; public readonly SceneData data; protected readonly WebSpace space; public readonly View by, on; protected readonly Joints winner, loser;
            protected readonly bool calm = Fx.Reduced, molten; protected readonly Color fluid; protected readonly float many;
            readonly List<Object> own = new(); readonly List<Action<float>> parts = new(); readonly List<(float t, Action act)> cues = new(); readonly HashSet<int> heard = new();
            readonly Dictionary<Material, SolidBrush> solids = new(); readonly System.Random random;
            struct Drop { public Vector3 from, v; public float t, size, land; }

            protected GoreScene(KombatGame game, SceneData scene, View attacker, View victim)
            {
                g = game; data = scene; by = attacker; on = victim; space = new WebSpace("Fatality " + scene.id); own.Add(space.at.gameObject); random = new System.Random(scene.id.Length * 7919);
                winner = g.JointsOf(by); loser = g.JointsOf(on); fluid = FluidOf(on); molten = fluid == Palette.Molten; many = calm ? .4f : 1f;
            }

            /// <summary>Poses both figures, or one of them, at a time, bones and all. For measuring before the scene.</summary>
            protected abstract void Sample(float t, View only = null);

            // ---- small things -------------------------------------------------------------------------

            protected static Vector3 V(float x, float y, float z) => new(x, y, z);
            protected static Color C(string hex) => Palette.Hex(hex).linear;
            /// <summary>Destroyed with the scene.</summary>
            protected T Own<T>(T thing) where T : Object { own.Add(thing); return thing; }
            protected Material Mine(Material look) => Own(new Material(look));
            protected float Dice() => (float)random.NextDouble();
            protected float Wob(float k) => (Dice() - .5f) * k;
            protected void Part(Action<float> draw) => parts.Add(draw);
            protected void Cue(float t, Action act) => cues.Add((t, act));
            protected static float Lerp(float a, float b, float k) => a + (b - a) * k;
            protected static float Cube(float u) => Out(Mathf.Clamp01(u));
            protected Vector3 Spot(Transform bone) => bone ? space.Back(bone.position) : Vector3.zero;
            protected static Vector3 About(float angle, Vector3 v) => WebSpace.About(angle, Vector3.right) * v;

            /// <summary>The grip of a hand: between wrist and knuckles.</summary>
            protected Vector3 Palm(int side)
            {
                var hand = winner.hand[side]; var fingers = side == 0 ? winner.fingersL : winner.fingersR; if (!hand) return Vector3.zero;
                return space.Back(fingers ? Vector3.Lerp(hand.position, fingers.position, .75f) : hand.position);
            }
            protected Vector3 Grip(bool both) => both ? Vector3.Lerp(Palm(1), Palm(0), .5f) : Palm(1);

            protected Transform Thing(string name, Transform parent = null) { var t = new GameObject(name).transform; t.SetParent(parent ? parent : space.at, false); return t; }
            /// <summary>A mesh of the scene at a place and turn of the scene.</summary>
            protected static Mesh Set(Mesh m, Vector3 p, Quaternion? q = null, Vector3? s = null) => Plates.Placed(m, Matrix4x4.TRS(WebSpace.Flip(p), WebSpace.Flip(q ?? Quaternion.identity), s ?? Vector3.one));
            protected GameObject Add(Transform parent, Mesh mesh, Material look, bool shadows = true) => Kit.Part(parent, mesh.name, Own(mesh), look, Vector3.zero, Vector3.one, shadows);
            protected SolidBrush Solid(Material look) { if (!solids.TryGetValue(look, out var b)) { solids[look] = b = new SolidBrush("Fatality", look); b.Begin(); } return b; }

            /// <summary>Draws the scene; both figures stand in their pose for `t`.</summary>
            public void Paint(float t)
            {
                foreach (var b in solids.Values) b.Begin();
                foreach (var p in parts) p(t);
                foreach (var b in solids.Values) b.End();
                for (int i = 0; i < cues.Count; i++) if (t >= cues[i].t && heard.Add(i) && t - cues[i].t < .25f) cues[i].act();
            }

            public virtual void Dispose()
            {
                foreach (var b in solids.Values) b.Dispose(); solids.Clear(); parts.Clear();
                foreach (var o in own) if (o) { if (o is GameObject thing) thing.SetActive(false); Destroy(o); }
                own.Clear();
            }

            // ---- light and smoke ------------------------------------------------------------------------

            protected void Flash(float t, Vector3 at, Color color, float size, float life = .16f) { var p = space.World(at); Part(now => g.Flash(now - t, p, color, size, life)); }
            protected void Smoke(float t, Vector3 at, Color color, int count, float size, float wide, float up, float life, int seed, float tall = 0f, float cover = .85f) { var p = space.World(at); Part(now => g.Smoke(seed, now - t, p, color, count, size, wide, up, life, tall, cover)); }

            /// <summary>A ribbon through places of the scene; `floor`: it lies on the ground instead of facing the viewer.</summary>
            protected void Band(int rows, Func<float, (Vector3 p, float wide, float cover)> row, Color c, float strength, float soft, bool floor = false)
            {
                var b = g.brush; for (int i = 0; i < rows; i++) { var (p, wide, cover) = row(i / (rows - 1f)); b.way[i] = space.World(p); b.wide[i] = wide; b.cover[i] = cover; b.face[i] = Vector3.up; }
                b.Ribbon(rows, c, strength, soft, floor);
            }

            /// <summary>Light behind a moving point: it burns from `from` to `to` and fades.</summary>
            protected void Trail(Vector3[] way, float from, float step, float to, float size, Color outer, Color inner, float reach)
            {
                if (calm) return;
                Vector3 At(float t) { float k = Mathf.Clamp((t - from) / step, 0f, way.Length - 1); int i = Mathf.Min(way.Length - 2, (int)k); return Vector3.Lerp(way[i], way[i + 1], k - i); }
                const float fade = .09f;
                Part(t =>
                {
                    if (t <= from || t >= to + fade) return;
                    float tip = Mathf.Min(to, t), tail = Mathf.Min(tip, Mathf.Max(from, t - reach)), rest = 1f - Mathf.Max(0f, t - to) / fade;
                    for (int layer = 0; layer < 2; layer++)
                        Band(22, s => (At(tip - (tip - tail) * s), size * (layer == 0 ? 1f : .5f) * Mathf.Pow(1f - s, .8f) * Mathf.Min(1f, Mathf.Sqrt(s * 7f)) * (1f + .14f * Mathf.Sin(s * 17f + t * 60f)) * (.5f + .5f * rest) + .001f, Mathf.Min(1f, 1.5f * Mathf.Pow(1f - s, 1.1f)) * rest), layer == 0 ? outer : inner, .95f, .5f);
                });
            }

            // ---- solid bits -----------------------------------------------------------------------------

            /// <summary>Solid things thrown from `at` at `t`: they land, hop once and stay. `lie`: height of the resting middle in sizes; `flat`: how they rest is given.</summary>
            protected void Scatter(float t, Vector3 at, float box, int count, SolidBrush.Part shape, Material[] looks, float speed, float up, Vector3 along, float size, float vary = .5f, float lie = .5f, bool flat = false)
            {
                var brushes = looks.Select(Solid).ToArray(); var list = new (Vector3 from, Vector3 v, Vector3 axis, Quaternion rest, float size, float low, float t1, float hop, float t2, float spin)[count];
                for (int i = 0; i < count; i++)
                {
                    float s = size * (1f - vary * Dice()), low = s * lie; var v = Any(.7f) * (speed * (.4f + .8f * Dice())); v.y += up * (.4f + .9f * Dice()); v += along * (.4f + Dice());
                    var from = space.World(at + V(Wob(box), Wob(box), Wob(box))); from.y = Mathf.Max(from.y, low); v = space.Way(v);
                    float t1 = (v.y + Mathf.Sqrt(v.y * v.y + 2f * G * (from.y - low))) / G, hop = Mathf.Min(1.3f, Mathf.Abs(v.y - G * t1) * .26f);
                    list[i] = (from, v, Any(1f).normalized, WebSpace.TurnYXZ(flat ? 0f : Wob(6f), Dice() * TurnRound, 0f), s, low, t1, hop, 2f * hop / G, 7f + 14f * Dice());
                }
                Part(now =>
                {
                    float a = now - t; if (a < 0f) return;
                    for (int i = 0; i < list.Length; i++)
                    {
                        ref var d = ref list[i]; float u = Mathf.Min(a, d.t1), k = Mathf.Clamp(a - d.t1, 0f, d.t2), far = u + .4f * k; var p = d.from + V(d.v.x * far, 0f, d.v.z * far); p.y = a < d.t1 ? d.from.y + d.v.y * u - G / 2f * u * u : d.low + d.hop * k - G / 2f * k * k;
                        var q = WebSpace.About(d.spin * u, d.axis); if (a > d.t1) q = Quaternion.Slerp(q, d.rest, Mathf.Min(1f, k / Mathf.Max(.03f, d.t2)));
                        brushes[i % brushes.Length].Add(shape, Matrix4x4.TRS(p, q, Vector3.one * d.size));
                    }
                });
            }
            protected Vector3 Any(float tall) { float a = Dice() * TurnRound, h = Dice() * 2f - 1f, r = Mathf.Sqrt(1f - h * h); return V(Mathf.Cos(a) * r, h * tall, Mathf.Sin(a) * r); }

            /// <summary>A pool that spreads on the floor; every step of its course widens it again to a size (m).</summary>
            protected void Pool(Material look, Vector3 at, (float t, float size)[] course, float height = .008f)
            {
                var waves = Enumerable.Range(0, 4).Select(i => (n: 2 + i + (int)(Dice() * 2f), o: Dice() * TurnRound, k: .05f + .07f * Dice())).ToArray(); const int n = 44;
                var v = new Vector3[n + 1]; var normal = Enumerable.Repeat(Vector3.up, n + 1).ToArray(); var tris = new List<int>();
                for (int i = 0; i < n; i++) { float a = i * TurnRound / n, r = 1f + waves.Sum(w => Mathf.Sin(a * w.n + w.o) * w.k); v[i + 1] = V(Mathf.Cos(a) * r, 0f, Mathf.Sin(a) * r); tris.AddRange(new[] { 0, (i + 1) % n + 1, i + 1 }); }
                var mesh = new Mesh { name = "Lache", vertices = v, normals = normal, triangles = tris.ToArray() }; NeutralUv(mesh); mesh.RecalculateBounds(); var pool = Add(space.at, mesh, look, false).transform; WebSpace.Put(pool, V(at.x, height, at.z));
                Part(t =>
                {
                    float size = 0f; for (int i = 0; i < course.Length; i++) { float next = i + 1 < course.Length ? course[i + 1].t : course[i].t + 1.1f; size = Lerp(size, course[i].size, 1f - Mathf.Pow(1f - Mathf.Clamp01((t - course[i].t) / Mathf.Max(.05f, next - course[i].t)), 2.4f)); }
                    pool.gameObject.SetActive(size > .004f); pool.localScale = V(size, 1f, size);
                });
            }

            /// <summary>Links along a line through `points`: every one looks along it, turned by `twist` against the one before. `stretch`: length in widths, 0 fits them end to end.</summary>
            protected static void Links(IReadOnlyList<Vector3> points, Func<float, float> wide, float twist, float stretch, Action<Matrix4x4> put)
            {
                int count = points.Count - 1;
                for (int i = 0; i < count; i++)
                {
                    var d = points[i + 1] - points[i]; float far = d.magnitude, w = wide((i + .5f) / count); if (w <= 0f || far < 1e-5f) continue;
                    put(Matrix4x4.TRS((points[i] + points[i + 1]) / 2f, Quaternion.FromToRotation(Vector3.up, d / far) * WebSpace.About(twist * i, Vector3.up), V(w, stretch > 0f ? stretch * w : far, w)));
                }
            }
            readonly List<Vector3> line = new();
            /// <summary>Links along a moving line of the scene: `at` gives the place at 0 … 1.</summary>
            protected void Chain(SolidBrush brush, SolidBrush.Part shape, int count, Func<float, Vector3> at, Func<float, float> wide, float twist = 0f, float stretch = 0f)
            {
                line.Clear(); for (int i = 0; i <= count; i++) line.Add(space.World(at(i / (float)count)));
                Links(line, wide, twist, stretch, m => brush.Add(shape, m));
            }

            // ---- what bleeds ------------------------------------------------------------------------------

            readonly List<Drop> rain = new(), melt = new();
            void Let(bool hot, float t, Vector3 from, Vector3 v, float size)
            {
                var d = new Drop { t = t, from = space.World(from), v = space.Way(v), size = size }; d.land = (d.v.y + Mathf.Sqrt(d.v.y * d.v.y + 2f * G * Mathf.Max(0f, d.from.y))) / G; (hot ? melt : rain).Add(d);
            }
            /// <summary>Drops that burst out of a place.</summary>
            protected void Splash(float t, Vector3 at, float count, Vector3 along, float wide, float size, float box = .08f)
            {
                for (int i = 0; i < Mathf.RoundToInt(count * many); i++) { float k = .3f + .9f * Dice(); Let(false, t + .035f * Dice(), at + V(Wob(box), Wob(box), Wob(box)), Any(1f) * (wide * k) + along * (.35f + .9f * Dice()), size * (.45f + 1.1f * Dice())); }
            }
            /// <summary>What runs out of a wound that moves; `beat` makes it pulse, `hot` is molten gold.</summary>
            protected void Stream(float from, float to, float count, Func<float, Vector3> at, Func<float, Vector3> along, float wide, float size, float beat = 0f, bool hot = false)
            {
                int n = Mathf.RoundToInt(count * many);
                for (int i = 0; i < n; i++) { float t = Lerp(from, to, (i + Dice()) / n), pulse = beat > 0f ? .35f + .65f * Mathf.Max(0f, Mathf.Sin((t - from) * beat + 1.2f)) : 1f; Let(hot, t, at(t), along(t) * (pulse * (.8f + .4f * Dice())) + V(Wob(wide), Wob(wide), Wob(wide)), size * (.5f + Dice())); }
            }
            /// <summary>Lets everything fall that has been collected.</summary>
            protected void Rain()
            {
                foreach (var (list, look) in new[] { (rain, Toon(fluid, 0f, .06f, molten ? Palette.Molten * .4f : null)), (melt, Toon(Palette.Hex("#ff9a14"), 0f, .1f, Palette.Hex("#ff5a00") * .5f)) })
                {
                    if (list.Count == 0) continue;
                    var brush = Solid(look); var drops = list.ToArray();
                    Part(now =>
                    {
                        for (int i = 0; i < drops.Length; i++)
                        {
                            ref var d = ref drops[i]; float t = now - d.t; if (t < 0f) continue;
                            if (t < d.land) { var v = d.v + Vector3.down * (G * t); float pace = v.magnitude, far = 1f + Mathf.Min(1.7f, pace * .28f); brush.Drop(d.from + d.v * t + Vector3.down * (G / 2f * t * t), pace > 1e-4f ? v / pace : Vector3.up, d.size / Mathf.Sqrt(far), d.size * far); }
                            else { float u = Cube((t - d.land) / .12f); var p = d.from + d.v * d.land; p.y = .010f + i * 2e-6f; brush.Blot(p, d.size * (1f + 1.1f * u), d.size * (1f + .9f * u)); }
                        }
                    });
                }
            }

            /// <summary>Where bones of the loser were during a stretch of the scene, taken once at 30 pictures a second.</summary>
            protected Func<string, float, Vector3> Record(float from, float to, params (string name, Transform bone)[] bones)
            {
                int n = Mathf.CeilToInt((to - from) * 30f); var ways = bones.ToDictionary(b => b.name, _ => new Vector3[n + 1]);
                for (int i = 0; i <= n; i++) { Sample(from + i / 30f, on); foreach (var (name, bone) in bones) ways[name][i] = Spot(bone); }
                return (name, t) => { float f = Mathf.Clamp((t - from) * 30f, 0f, n); int i = Mathf.Min(n - 1, (int)f); return Vector3.Lerp(ways[name][i], ways[name][i + 1], f - i); };
            }

            /// <summary>Wounds a blow opens on the skin at `t`: raw patches where lines from the winner meet it, carried by the nearest of `bones`, there until `until`.</summary>
            protected void Wounds(Dismember body, Transform[] bones, Material look, float until, params (float t, Vector3 at, float size, int count, float spread)[] list)
            {
                var ball = Own(Plates.Ball(Vector3.one, default, 10, 6)); var v = ball.vertices; for (int i = 0; i < v.Length; i++) { float k = 1f + .28f * Mathf.Sin(v[i].x * 7f + 1f) * Mathf.Cos(v[i].y * 6f + 2f); v[i] = V(v[i].x * k, v[i].y * k, v[i].z * .3f); } ball.vertices = v; ball.RecalculateNormals();
                var made = new List<(float t, GameObject thing)>(); bones = bones.Where(b => b).ToArray();
                foreach (var w in list)
                {
                    Sample(w.t - .02f, on); var turns = new float[w.count]; var lines = new Vector2[w.count];
                    for (int i = 0; i < w.count; i++) { float a = turns[i] = Dice() * TurnRound, r = i > 0 ? w.spread * Mathf.Sqrt(Dice()) : 0f; lines[i] = new Vector2(w.at.x + Mathf.Cos(a) * r, w.at.y + Mathf.Sin(a) * r); }
                    var hits = body.Meet(space, lines, w.at.z - 1f);
                    for (int i = 0; i < w.count; i++)
                    {
                        if (hits[i] is not { } hit || hit.at.z > w.at.z + .4f || bones.Length == 0) continue;
                        float size = w.size * (i > 0 ? .3f + .45f * Dice() : 1f); var p = space.World(hit.at); var bone = bones.OrderBy(b => (b.position - p).sqrMagnitude).First();
                        var patch = Kit.Part(null, "Wunde", ball, look, Vector3.zero, Vector3.one, false); own.Add(patch);
                        patch.transform.SetPositionAndRotation(p, space.World(Quaternion.FromToRotation(Vector3.forward, hit.normal) * WebSpace.About(turns[i], Vector3.forward))); patch.transform.localScale = V(size, size * (.7f + .5f * Dice()), size); patch.transform.SetParent(bone, true); patch.SetActive(false); made.Add((w.t, patch));
                    }
                }
                Part(t => { foreach (var (from, thing) in made) if (thing) thing.SetActive(t >= from && t < until); });
            }

            // ---- the weapon ---------------------------------------------------------------------------------

            /// <summary>Where the blows land.</summary>
            protected readonly List<(float t, Vector3 goal)> goals = new();
            /// <summary>Turn of the winner against the way he stands in the clip.</summary>
            protected Quaternion turned = Quaternion.identity;
            protected bool Both(float t) { for (int i = 0; i + 1 < data.both.Length; i += 2) if (t * 1000f >= data.both[i] && t * 1000f < data.both[i + 1]) return true; return false; }

            /// <summary>
            /// The weapon in the hands for `t` (it points along +y from the grip), by its course of pitch and yaw; at every blow
            /// its head passes through the goal. Returns the place of the head.
            /// </summary>
            protected Vector3 Wield(Transform thing, float t, float length, float grown = 1f)
            {
                float ms = t * 1000f; var k = data.keys; int i = 0, last = k.Length / 3 - 2; while (i < last && k[3 * (i + 1)] <= ms) i++;
                float u = Mathf.Clamp01((ms - k[3 * i]) / (k[3 * i + 3] - k[3 * i])), pitch = Lerp(k[3 * i + 1], k[3 * i + 4], u) * Mathf.Deg2Rad, yaw = Lerp(k[3 * i + 2], k[3 * i + 5], u) * Mathf.Deg2Rad, both = 0f;
                for (int n = 0; n + 1 < data.both.Length; n += 2) both = Mathf.Max(both, Over(ms, data.both[n], data.both[n] + 90f) * (1f - Over(ms, data.both[n + 1] - 90f, data.both[n + 1])));
                var a = Vector3.Lerp(Palm(1), Palm(0), .5f * both); var d = turned * V(Mathf.Sin(yaw) * Mathf.Cos(pitch), Mathf.Sin(pitch), Mathf.Cos(yaw) * Mathf.Cos(pitch)); float far = length;
                foreach (var (at, goal) in goals) { float near = 1f - Mathf.Abs(t - at) / .085f; if (near <= 0f) continue; near = Smooth(near); var to = goal - a; far = Lerp(far, Mathf.Clamp(to.magnitude, length * .8f, length * 1.25f), near); d = Vector3.Lerp(d, to.normalized, near).normalized; }
                // Its face looks the way it is swung: ahead while it points up, down while it points ahead.
                var face = turned * V(0f, -Mathf.Cos(pitch), Mathf.Sin(pitch)); face = (face - d * Vector3.Dot(face, d)).normalized;
                if (thing) WebSpace.Put(thing, a, Quaternion.LookRotation(face, d), V(1f, far / length, 1f) * Mathf.Max(.01f, grown));
                return a + d * far;
            }
            /// <summary>Tail of the weapon's head at every blow.</summary>
            protected void Sweep(float length, float size, Color outer, Color inner, int rows, float before, float after)
            {
                if (calm) return;
                foreach (var (b, _) in goals) { var way = new Vector3[rows]; for (int i = 0; i < rows; i++) { float t = b - before + i * .02f; Sample(t, by); way[i] = Wield(null, t, length); } Trail(way, b - before, .02f, b + after, size, outer, inner, .07f); }
            }
        }
    }
}

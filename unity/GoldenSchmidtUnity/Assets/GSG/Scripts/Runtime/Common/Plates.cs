using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace GSG
{
    /// <summary>
    /// Cut plates for shields, anvil, claws and broken ground (port of src/three/plates.ts): outlines, the pieces they
    /// break into, and bevelled plates of them. Plates face the viewer who looks along +Z.
    /// </summary>
    public static class Plates
    {
        /// <summary>A repeatable row of numbers 0 … 1, the same on every device.</summary>
        public static System.Func<float> Dice(int seed)
        {
            uint state = unchecked((uint)seed * 2654435761u + 1u);
            return () => { state = unchecked(state * 1664525u + 1013904223u); return (state >> 8) / 16777216f; };
        }

        public static Vector2[] Outline(params float[] xy) => Enumerable.Range(0, xy.Length / 2).Select(i => new Vector2(xy[2 * i], xy[2 * i + 1])).ToArray();
        public static Vector2 Middle(IReadOnlyList<Vector2> p) { var sum = Vector2.zero; foreach (var q in p) sum += q; return sum / p.Count; }
        public static Vector2[] Moved(IEnumerable<Vector2> p, Vector2 by) => p.Select(q => q + by).ToArray();
        /// <summary>The outline grown around its middle.</summary>
        public static Vector2[] Grown(Vector2[] shape, float k) { var m = Middle(shape); return shape.Select(p => (p - m) * k + m).ToArray(); }

        /// <summary>Seeds spread over an outline; best of a few candidates keeps them apart.</summary>
        public static Vector2[] SeedsIn(Vector2[] shape, int count, int seed)
        {
            var dice = Dice(seed); var list = new List<Vector2>();
            Vector2 low = shape[0], high = shape[0];
            foreach (var p in shape) { low = Vector2.Min(low, p); high = Vector2.Max(high, p); }
            while (list.Count < count)
            {
                Vector2 best = default; float far = -1f;
                for (int k = 0; k < 12; k++)
                {
                    var p = new Vector2(Mathf.Lerp(low.x, high.x, dice()), Mathf.Lerp(low.y, high.y, dice()));
                    float d = list.Count == 0 ? 9f : list.Min(o => (o - p).magnitude);
                    if (d > far) { far = d; best = p; }
                }
                list.Add(best);
            }
            return list.ToArray();
        }

        /// <summary>Cuts an outline into pieces around the seeds, with half a `gap` missing on either side of every cut.</summary>
        public static List<Vector2[]> Shatter(Vector2[] shape, Vector2[] seeds, float gap)
        {
            var pieces = new List<Vector2[]>();
            for (int i = 0; i < seeds.Length; i++)
            {
                var piece = new List<Vector2>(shape);
                for (int j = 0; j < seeds.Length && piece.Count > 0; j++)
                {
                    if (j == i) continue;
                    var n = seeds[j] - seeds[i]; float far = n.magnitude; n /= far;
                    float limit = Vector2.Dot(n, seeds[i]) + far / 2f - gap / 2f; var kept = new List<Vector2>();
                    for (int k = 0; k < piece.Count; k++)
                    {
                        Vector2 p = piece[k], q = piece[(k + 1) % piece.Count]; float a = Vector2.Dot(n, p) - limit, b = Vector2.Dot(n, q) - limit;
                        if (a <= 0f) kept.Add(p);
                        if ((a < 0f && b > 0f) || (a > 0f && b < 0f)) kept.Add(Vector2.Lerp(p, q, a / (a - b)));
                    }
                    piece = kept;
                }
                if (piece.Count > 2) pieces.Add(piece.ToArray());
            }
            return pieces;
        }

        /// <summary>A sickle between two arcs: tips at ±`half` on the y axis, bulging to +x.</summary>
        public static Vector2[] Sickle(float half, float outer, float inner, int n = 14)
        {
            var list = new List<Vector2>();
            for (int i = 0; i <= n; i++) { float u = i / (float)n * 2f - 1f; list.Add(new Vector2(outer * (1f - u * u), half * u)); }
            for (int i = n - 1; i > 0; i--) { float u = i / (float)n * 2f - 1f; list.Add(new Vector2(inner * (1f - u * u), half * u)); }
            return list.ToArray();
        }

        static float Area(IReadOnlyList<Vector2> p) { float a = 0f; for (int i = 0, j = p.Count - 1; i < p.Count; j = i++) a += p[j].x * p[i].y - p[i].x * p[j].y; return a / 2f; }

        /// <summary>Ear clipping; the outline runs counterclockwise.</summary>
        static List<int> Triangles(IReadOnlyList<Vector2> p)
        {
            var left = Enumerable.Range(0, p.Count).ToList(); var tris = new List<int>();
            static float Cross(Vector2 a, Vector2 b, Vector2 c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
            int guard = 0;
            while (left.Count > 3 && guard++ < 4000)
            {
                bool cut = false;
                for (int i = 0; i < left.Count && !cut; i++)
                {
                    int ia = left[(i + left.Count - 1) % left.Count], ib = left[i], ic = left[(i + 1) % left.Count];
                    if (Cross(p[ia], p[ib], p[ic]) <= 1e-9f) continue;
                    bool clear = true;
                    foreach (int k in left)
                    {
                        if (k == ia || k == ib || k == ic) continue;
                        if (Cross(p[ia], p[ib], p[k]) >= 0f && Cross(p[ib], p[ic], p[k]) >= 0f && Cross(p[ic], p[ia], p[k]) >= 0f) { clear = false; break; }
                    }
                    if (!clear) continue;
                    tris.AddRange(new[] { ia, ib, ic }); left.RemoveAt(i); cut = true;
                }
                // Only flat corners are left.
                if (!cut) left.RemoveAt(0);
            }
            if (left.Count == 3) tris.AddRange(left);
            return tris;
        }

        /// <summary>The outline moved inwards by `by`.</summary>
        static Vector2[] Inset(Vector2[] p, float by)
        {
            var list = new Vector2[p.Length];
            for (int i = 0; i < p.Length; i++)
            {
                Vector2 a = (p[i] - p[(i + p.Length - 1) % p.Length]).normalized, b = (p[(i + 1) % p.Length] - p[i]).normalized, na = new(-a.y, a.x), nb = new(-b.y, b.x), n = na + nb;
                float k = Mathf.Max(.5f, Vector2.Dot(n, na)); // Sharp corners are not drawn in further than twice the bevel.
                list[i] = p[i] + n / k * by;
            }
            return list;
        }

        /// <summary>A plate `depth` thick between z = -depth (the face the viewer sees) and 0, with bevelled edges and hard corners.</summary>
        public static Mesh Plate(Vector2[] shape, float depth, float bevel = 0f)
        {
            var p = Area(shape) < 0f ? shape.Reverse().ToArray() : shape; int n = p.Length;
            var verts = new List<Vector3>(); var tris = new List<int>();
            var small = bevel > 0f ? Inset(p, bevel) : p; var flat = Triangles(small);
            // Front and back; a counterclockwise outline is seen from -Z turned round, so the front keeps the reverse order.
            for (int side = 0; side < 2; side++)
            {
                int first = verts.Count; float z = side == 0 ? -depth : 0f;
                foreach (var q in small) verts.Add(new Vector3(q.x, q.y, z));
                for (int i = 0; i < flat.Count; i += 3) if (side == 0) tris.AddRange(new[] { first + flat[i], first + flat[i + 2], first + flat[i + 1] }); else tris.AddRange(new[] { first + flat[i], first + flat[i + 1], first + flat[i + 2] });
            }
            void Band(Vector2[] a, float za, Vector2[] b, float zb)
            {
                for (int i = 0; i < n; i++)
                {
                    int j = (i + 1) % n, first = verts.Count;
                    verts.Add(new Vector3(a[i].x, a[i].y, za)); verts.Add(new Vector3(a[j].x, a[j].y, za)); verts.Add(new Vector3(b[i].x, b[i].y, zb)); verts.Add(new Vector3(b[j].x, b[j].y, zb));
                    tris.AddRange(new[] { first, first + 1, first + 2, first + 1, first + 3, first + 2 });
                }
            }
            if (bevel > 0f) { Band(small, -depth, p, -depth + bevel); Band(p, -depth + bevel, p, -bevel); Band(p, -bevel, small, 0f); } else Band(p, -depth, p, 0f);
            return Closed("Platte", verts, tris);
        }

        /// <summary>The same plate between z = 0 and `depth`; `middle` puts it astride z = 0.</summary>
        public static Mesh Slab(Vector2[] shape, float depth, float bevel = 0f, bool middle = false)
        {
            var m = Plate(shape, depth, bevel); var v = m.vertices;
            for (int i = 0; i < v.Length; i++) v[i].z += middle ? depth / 2f : depth;
            m.vertices = v; m.RecalculateBounds(); return m;
        }

        /// <summary>Chipped rock: every corner of the mesh a little off, every face flat.</summary>
        public static Mesh Chipped(Mesh source, float k, int seed)
        {
            var dice = Dice(seed); var moved = new Dictionary<Vector3Int, Vector3>(); var v = source.vertices; var t = source.triangles; var verts = new Vector3[t.Length]; var tris = new int[t.Length];
            for (int i = 0; i < t.Length; i++)
            {
                var p = v[t[i]]; var id = Vector3Int.RoundToInt(p * 2000f);
                if (!moved.TryGetValue(id, out var d)) moved[id] = d = new Vector3(dice() - .5f, dice() - .5f, dice() - .5f) * k;
                verts[i] = p + d; tris[i] = i;
            }
            return Closed("Fels", new List<Vector3>(verts), new List<int>(tris));
        }

        /// <summary>A ball with the given half axes around `at`.</summary>
        public static Mesh Ball(Vector3 half, Vector3 at = default, int sides = 10, int rows = 6)
        {
            var profile = new Vector2[rows + 1];
            for (int i = 0; i <= rows; i++) { float a = -Mathf.PI / 2f + i * Mathf.PI / rows; profile[i] = new Vector2(i == 0 || i == rows ? 0f : Mathf.Cos(a), Mathf.Sin(a)); }
            return Placed(Kit.Lathe(profile, sides), Matrix4x4.TRS(at, Quaternion.identity, half));
        }
        /// <summary>A tapered cylinder along y from `at` upwards.</summary>
        public static Mesh Tube(float low, float high, float length, Vector3 at = default, int sides = 8, int rows = 2)
        {
            var profile = new List<Vector2> { Vector2.zero };
            for (int i = 0; i <= rows; i++) { float u = i / (float)rows; profile.Add(new Vector2(Mathf.Lerp(low, high, u), length * u)); }
            profile.Add(new Vector2(0f, length));
            return Placed(Kit.Lathe(profile, sides), Matrix4x4.Translate(at));
        }
        public static Mesh Placed(Mesh m, Matrix4x4 to)
        {
            var v = m.vertices; for (int i = 0; i < v.Length; i++) v[i] = to.MultiplyPoint3x4(v[i]);
            m.vertices = v; m.RecalculateNormals(); m.RecalculateBounds(); return m;
        }
        public static Mesh Joined(params Mesh[] parts)
        {
            var m = new Mesh { name = "Verbund" };
            m.CombineMeshes(parts.Select(p => new CombineInstance { mesh = p, transform = Matrix4x4.identity }).ToArray());
            return m;
        }

        /// <summary>A frame: the outline without the part inside `hole`, which has as many points.</summary>
        public static Mesh Frame(Vector2[] shape, Vector2[] hole, float depth, float bevel = 0f)
        {
            if (Area(shape) < 0f) { shape = shape.Reverse().ToArray(); hole = hole.Reverse().ToArray(); }
            int n = shape.Length; var verts = new List<Vector3>(); var tris = new List<int>();
            Vector2[] so = bevel > 0f ? Inset(shape, bevel) : shape, si = bevel > 0f ? Inset(hole, -bevel) : hole;
            void Band(Vector2[] a, float za, Vector2[] b, float zb)
            {
                for (int i = 0; i < n; i++)
                {
                    int j = (i + 1) % n, first = verts.Count;
                    verts.Add(new Vector3(a[i].x, a[i].y, za)); verts.Add(new Vector3(a[j].x, a[j].y, za)); verts.Add(new Vector3(b[i].x, b[i].y, zb)); verts.Add(new Vector3(b[j].x, b[j].y, zb));
                    tris.AddRange(new[] { first, first + 1, first + 2, first + 1, first + 3, first + 2 });
                }
            }
            Band(si, -depth, so, -depth); Band(so, -depth, shape, -depth + bevel); Band(shape, -depth + bevel, shape, 0f); Band(hole, 0f, hole, -depth + bevel); Band(hole, -depth + bevel, si, -depth);
            return Closed("Rahmen", verts, tris);
        }

        /// <summary>Bends a plate around the upright axis, the edges going away from the viewer.</summary>
        public static Mesh Bend(Mesh m, float k)
        {
            var v = m.vertices; for (int i = 0; i < v.Length; i++) v[i].z += k * v[i].x * v[i].x;
            m.vertices = v; m.RecalculateNormals(); m.RecalculateBounds(); return m;
        }

        /// <summary>A tube along a course of (radius, distance) rows with rounded ends: bones, fingers.</summary>
        public static Mesh Closed(string name, List<Vector3> verts, List<int> tris)
        {
            // Corners stay hard: every triangle keeps its own points unless it lies flat with its neighbours (they already share theirs).
            var mesh = new Mesh { name = name, vertices = verts.ToArray(), triangles = tris.ToArray() };
            Kit.NeutralUv(mesh); mesh.RecalculateNormals(); mesh.RecalculateBounds();
            return mesh;
        }
    }
}

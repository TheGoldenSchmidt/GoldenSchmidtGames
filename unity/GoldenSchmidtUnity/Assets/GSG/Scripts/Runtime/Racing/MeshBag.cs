using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GSG.Racing
{
    /// <summary>Between the UnityEngine-free core and the scene.</summary>
    public static class RaceSpace
    {
        public static Vector3 U(this System.Numerics.Vector3 v) => new Vector3(v.X, v.Y, v.Z);
        /// <summary>A point beside, along and above a place on the track.</summary>
        public static Vector3 On(this RaceTrack t, float s, float lat, float height = 0f) => t.Point(s, lat, height).U();
        public static Quaternion Facing(this RaceTrack t, float s) { var a = t.At(s); return Quaternion.LookRotation(a.fwd.U(), a.up.U()); }
    }

    /// <summary>
    /// Collects coloured primitives into a few big meshes (one per map cell) instead of hundreds of objects:
    /// flat shaded, vertex colours from the palette, neutral UVs for GSG/Toon.
    /// </summary>
    public sealed class MeshBag
    {
        sealed class Chunk
        {
            public readonly List<Vector3> v = new(), n = new();
            public readonly List<Color> c = new();
            public readonly List<int> t = new();
        }

        readonly Dictionary<(int, int), Chunk> chunks = new();
        readonly float cell;
        /// <summary>Placement of everything that is added next.</summary>
        public Matrix4x4 at = Matrix4x4.identity;

        /// <param name="cell">Edge of a map cell in metres; 0 = everything in one mesh.</param>
        public MeshBag(float cell = 0f) { this.cell = cell; }

        static Material painted;
        /// <summary>The toon material that takes its colour from the vertices.</summary>
        public static Material Painted
        {
            get
            {
                if (painted) return painted;
                painted = new Material(Resources.Load<Material>("GSG/Materials/Flag")) { name = "Rennwelt" };
                painted.SetColor("_BaseColor", Color.white);
                painted.SetFloat("_EdgeWidth", 0f);
                painted.SetFloat("_RimPower", 0.1f);
                painted.SetFloat("_VertexColor", 1f);
                painted.SetColor("_ShadowTint", new Color(0.5f, 0.47f, 0.8f));
                return painted;
            }
        }

        public MeshBag Place(Vector3 pos, Quaternion rot, float scale = 1f) { at = Matrix4x4.TRS(pos, rot, Vector3.one * scale); return this; }
        public MeshBag Place(Vector3 pos, float yaw = 0f, float scale = 1f) => Place(pos, Quaternion.Euler(0f, yaw, 0f), scale);
        public MeshBag Home() { at = Matrix4x4.identity; return this; }

        Chunk For(Vector3 p)
        {
            var key = cell <= 0f ? (0, 0) : (Mathf.FloorToInt(p.x / cell), Mathf.FloorToInt(p.z / cell));
            if (!chunks.TryGetValue(key, out var c)) chunks[key] = c = new Chunk();
            return c;
        }

        static readonly Dictionary<Color, Color> linear = new();
        static Color Linear(Color c)
        {
            if (linear.Count > 4000) linear.Clear();
            if (!linear.TryGetValue(c, out var l)) linear[c] = l = c.linear;
            return l;
        }

        /// <summary>A triangle facing <paramref name="outward"/>.</summary>
        public void Tri(Vector3 a, Vector3 b, Vector3 c, Vector3 outward, Color color)
        {
            a = at.MultiplyPoint3x4(a); b = at.MultiplyPoint3x4(b); c = at.MultiplyPoint3x4(c); outward = at.MultiplyVector(outward);
            var n = Vector3.Cross(b - a, c - a);
            if (n.sqrMagnitude < 1e-12f) return;
            if (Vector3.Dot(n, outward) < 0f) { (b, c) = (c, b); n = -n; }
            n.Normalize();
            var k = For(a); int i = k.v.Count; color = Linear(color);
            k.v.Add(a); k.v.Add(b); k.v.Add(c);
            for (int j = 0; j < 3; j++) { k.n.Add(n); k.c.Add(color); k.t.Add(i + j); }
        }

        /// <summary>A flat quad (corners in order around it) facing <paramref name="outward"/>.</summary>
        public void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 outward, Color color)
        {
            var n = Vector3.Cross(b - a, c - a);
            if (n.sqrMagnitude < 1e-12f) n = Vector3.Cross(c - a, d - a);
            if (n.sqrMagnitude < 1e-12f) return;
            if (Vector3.Dot(n, outward) < 0f) n = -n;
            Quad(a, b, c, d, n.normalized, n.normalized, color, color);
        }

        /// <summary>A quad with its own normals and colours at the near (a, b) and far (c, d) edge.</summary>
        public void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 nearNormal, Vector3 farNormal, Color near, Color far)
        {
            a = at.MultiplyPoint3x4(a); b = at.MultiplyPoint3x4(b); c = at.MultiplyPoint3x4(c); d = at.MultiplyPoint3x4(d);
            nearNormal = at.MultiplyVector(nearNormal).normalized; farNormal = at.MultiplyVector(farNormal).normalized;
            var k = For(a); int i = k.v.Count;
            k.v.Add(a); k.v.Add(b); k.v.Add(c); k.v.Add(d);
            k.n.Add(nearNormal); k.n.Add(nearNormal); k.n.Add(farNormal); k.n.Add(farNormal);
            near = Linear(near); far = Linear(far);
            k.c.Add(near); k.c.Add(near); k.c.Add(far); k.c.Add(far);
            var face = Vector3.Cross(b - a, c - a);
            if (face.sqrMagnitude < 1e-12f) face = Vector3.Cross(c - a, d - a);
            bool front = Vector3.Dot(face, nearNormal + farNormal) >= 0f;
            int p = front ? i + 1 : i + 2, q = front ? i + 2 : i + 1, r = front ? i + 2 : i + 3, s = front ? i + 3 : i + 2;
            k.t.Add(i); k.t.Add(p); k.t.Add(q); k.t.Add(i); k.t.Add(r); k.t.Add(s);
        }

        public void Box(Vector3 center, Vector3 size, Color color, Quaternion? rotation = null, Color? top = null)
        {
            var r = rotation ?? Quaternion.identity; var h = size / 2f;
            Vector3 P(float x, float y, float z) => center + r * new Vector3(x * h.x, y * h.y, z * h.z);
            Quad(P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), r * Vector3.up, top ?? color);
            Quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), r * Vector3.down, color);
            Quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), r * Vector3.forward, color);
            Quad(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), r * Vector3.back, color);
            Quad(P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1), r * Vector3.right, color);
            Quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), r * Vector3.left, color);
        }

        /// <summary>Column, cone or frustum standing on <paramref name="foot"/>; rotation tips it over.</summary>
        public void Prism(Vector3 foot, float bottom, float top, float height, int sides, Color color, Color? cap = null, Quaternion? rotation = null, float turn = 0f)
        {
            var r = rotation ?? Quaternion.identity;
            var head = foot + r * Vector3.up * height;
            for (int i = 0; i < sides; i++)
            {
                float a = (i + turn) * Mathf.PI * 2f / sides, b = (i + 1 + turn) * Mathf.PI * 2f / sides;
                var da = r * new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)); var db = r * new Vector3(Mathf.Cos(b), 0f, Mathf.Sin(b));
                var mid = da + db;
                if (top > 0.001f) { Quad(foot + da * bottom, foot + db * bottom, head + db * top, head + da * top, mid, color); Tri(head, head + da * top, head + db * top, r * Vector3.up, cap ?? color); }
                else Tri(foot + da * bottom, foot + db * bottom, head, mid + r * Vector3.up * 0.2f, color);
                Tri(foot, foot + da * bottom, foot + db * bottom, r * Vector3.down, cap ?? color);
            }
        }

        /// <summary>Hull through cross-sections with the same number of points; one colour per side.</summary>
        public void Loft(Vector3[][] rings, Color[] colors, bool capStart = true, bool capEnd = true)
        {
            int n = rings[0].Length;
            Vector3 Mid(Vector3[] ring) { var m = Vector3.zero; foreach (var p in ring) m += p; return m / n; }
            for (int k = 0; k + 1 < rings.Length; k++)
            {
                var center = (Mid(rings[k]) + Mid(rings[k + 1])) / 2f;
                for (int i = 0; i < n; i++)
                {
                    int j = (i + 1) % n;
                    var a = rings[k][i]; var b = rings[k][j]; var c = rings[k + 1][j]; var d = rings[k + 1][i];
                    Quad(a, b, c, d, (a + b + c + d) / 4f - center, colors[i % colors.Length]);
                }
            }
            void Cap(Vector3[] ring, Vector3 outward) { var m = Mid(ring); for (int i = 0; i < n; i++) Tri(m, ring[i], ring[(i + 1) % n], outward, colors[0]); }
            if (capStart) Cap(rings[0], Mid(rings[0]) - Mid(rings[1]));
            if (capEnd) Cap(rings[^1], Mid(rings[^1]) - Mid(rings[^2]));
        }

        /// <summary>Part of a ring (gates, tyres, arches) around the local z axis of the rotation, angles in degrees.</summary>
        public void Arc(Vector3 center, Quaternion rotation, float radius, float tube, float from, float to, int segments, Color color, Color? second = null, int sides = 6)
        {
            for (int i = 0; i < segments; i++)
            {
                float a = Mathf.Lerp(from, to, i / (float)segments) * Mathf.Deg2Rad, b = Mathf.Lerp(from, to, (i + 1) / (float)segments) * Mathf.Deg2Rad;
                Vector3 da = new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0f), db = new Vector3(Mathf.Cos(b), Mathf.Sin(b), 0f);
                var paint = second.HasValue && i % 2 == 1 ? second.Value : color;
                for (int k = 0; k < sides; k++)
                {
                    float p = k * Mathf.PI * 2f / sides, q = (k + 1) * Mathf.PI * 2f / sides;
                    Vector3 P(Vector3 d, float w) => center + rotation * (d * (radius + Mathf.Cos(w) * tube) + Vector3.forward * (Mathf.Sin(w) * tube));
                    var pa = P(da, p); var pb = P(db, p); var pc = P(db, q); var pd = P(da, q);
                    Quad(pa, pb, pc, pd, (pa + pb + pc + pd) / 4f - (center + rotation * ((da + db) / 2f * radius)), paint);
                }
            }
        }

        /// <summary>An irregular boulder; the same seed always gives the same stone.</summary>
        public void Rock(Vector3 center, Vector3 size, Color color, Color top, int seed)
        {
            const int rows = 4, cols = 7;
            var state = new System.Random(seed);
            var ring = new Vector3[rows + 1, cols];
            for (int r = 0; r <= rows; r++)
            {
                float v = r / (float)rows, y = Mathf.Cos(v * Mathf.PI), w = Mathf.Sin(Mathf.Clamp(v, 0.09f, 0.96f) * Mathf.PI);
                for (int c = 0; c < cols; c++)
                {
                    float a = (c + 0.5f * (r % 2)) * Mathf.PI * 2f / cols, k = 0.8f + 0.35f * (float)state.NextDouble();
                    ring[r, c] = center + Vector3.Scale(size * 0.5f, new Vector3(Mathf.Cos(a) * w * k, y * (0.88f + 0.2f * (float)state.NextDouble()), Mathf.Sin(a) * w * k));
                }
            }
            for (int r = 0; r < rows; r++)
                for (int c = 0; c < cols; c++)
                {
                    int d = (c + 1) % cols;
                    var o = (ring[r, c] + ring[r + 1, d]) / 2f - center;
                    var paint = r == 0 ? top : Color.Lerp(color, top, r == 1 ? 0.35f : 0f);
                    Tri(ring[r, c], ring[r, d], ring[r + 1, c], o, paint);
                    Tri(ring[r, d], ring[r + 1, d], ring[r + 1, c], o, paint);
                }
            for (int c = 0; c < cols; c++) Tri(ring[0, c], ring[0, (c + 1) % cols], center + Vector3.up * size.y * 0.5f, Vector3.up, top);
        }

        /// <summary>Creates the mesh objects. With <paramref name="outline"/> an ink contour is drawn around the hull (vehicles, items).</summary>
        public GameObject Build(Transform parent, string name, Material material = null, bool shadows = true, bool outline = false)
        {
            var root = new GameObject(name);
            root.transform.SetParent(parent, false);
            foreach (var c in chunks.Values)
            {
                if (c.v.Count == 0) continue;
                var mesh = new Mesh { name = name, indexFormat = c.v.Count > 65000 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
                mesh.SetVertices(c.v); mesh.SetNormals(c.n); mesh.SetColors(c.c); mesh.SetTriangles(c.t, 0);
                Kit.NeutralUv(mesh);
                mesh.RecalculateBounds();
                var go = chunks.Count == 1 ? root : new GameObject(name + " Teil");
                if (go != root) go.transform.SetParent(root.transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = mesh;
                var r = go.AddComponent<MeshRenderer>();
                r.sharedMaterial = material ? material : Painted;
                r.shadowCastingMode = shadows ? ShadowCastingMode.On : ShadowCastingMode.Off;
                if (outline) Contour(go.transform, c);
            }
            return root;
        }

        /// <summary>The outline shader pushes along the normals: a welded copy with shared normals keeps the contour closed.</summary>
        static void Contour(Transform parent, Chunk c)
        {
            var index = new Dictionary<Vector3Int, int>(); var v = new List<Vector3>(); var n = new List<Vector3>(); var t = new List<int>();
            var map = new int[c.v.Count];
            for (int i = 0; i < c.v.Count; i++)
            {
                var key = Vector3Int.RoundToInt(c.v[i] * 500f);
                if (!index.TryGetValue(key, out int at)) { index[key] = at = v.Count; v.Add(c.v[i]); n.Add(Vector3.zero); }
                n[at] += c.n[i]; map[i] = at;
            }
            for (int i = 0; i < n.Count; i++) n[i] = n[i].sqrMagnitude > 1e-6f ? n[i].normalized : Vector3.up;
            foreach (int i in c.t) t.Add(map[i]);
            var mesh = new Mesh { name = "Kontur" };
            mesh.SetVertices(v); mesh.SetNormals(n); mesh.SetTriangles(t, 0); mesh.RecalculateBounds();
            Kit.Part(parent, "Kontur", mesh, Outline, Vector3.zero, null, false);
        }

        static Material ink;
        static Material Outline
        {
            get
            {
                if (ink) return ink;
                ink = new Material(Resources.Load<Material>("GSG/Materials/Outline")) { name = "Fahrzeugkontur" };
                ink.SetFloat("_OutlineWidth", 0.028f);
                return ink;
            }
        }
    }
}

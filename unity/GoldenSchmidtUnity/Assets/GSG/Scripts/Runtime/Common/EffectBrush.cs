using System.Collections.Generic;
using UnityEngine;
using Object = UnityEngine.Object;
using UnityEngine.Rendering;

namespace GSG
{
    /// <summary>
    /// Draws the see-through parts of effects (smoke, light, trails, rings) anew every frame into one mesh: one draw
    /// call however many effects run, and every effect stays a function of its age. What is added later lies on top.
    /// Colours are linear and may exceed 1 (bloom). Shapes come from the shader GSG/Effect, without textures.
    /// </summary>
    public sealed class EffectBrush
    {
        public enum Form { Full, Light, Cloud, Soft }
        const int Most = 60000;

        readonly List<Vector3> at = new(4096);
        readonly List<Color> ink = new(4096);
        readonly List<Vector4> form = new(4096);
        readonly List<int> faces = new(12288);
        readonly Mesh mesh;
        readonly GameObject view;
        Vector3 eye, right, up;

        /// <summary>The course of the next <see cref="Ribbon"/>: point, half width, cover and, for ribbons on a surface, the direction it faces.</summary>
        public readonly Vector3[] way = new Vector3[64], face = new Vector3[64];
        public readonly float[] wide = new float[64], cover = new float[64];

        public EffectBrush(string name)
        {
            mesh = new Mesh { name = name };
            mesh.MarkDynamic();
            view = new GameObject(name);
            view.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = view.AddComponent<MeshRenderer>();
            r.sharedMaterial = Resources.Load<Material>("GSG/Materials/Effect");
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            view.SetActive(false);
        }

        public void Begin(Camera cam)
        {
            var t = cam.transform;
            eye = t.position; right = t.right; up = t.up;
            at.Clear(); ink.Clear(); form.Clear(); faces.Clear();
        }

        public void End()
        {
            view.SetActive(faces.Count > 0);
            if (faces.Count == 0) return;
            mesh.Clear();
            mesh.SetVertices(at); mesh.SetColors(ink); mesh.SetUVs(0, form); mesh.SetTriangles(faces, 0, false);
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 60f);
        }

        int Point(Vector3 p, Color c, float a, float u, float v, Form f, float extra)
        {
            c.a = a;
            at.Add(p); ink.Add(c); form.Add(new Vector4(u, v, (int)f, extra));
            return at.Count - 1;
        }

        void Quad(int a, int b, int c, int d) { faces.Add(a); faces.Add(b); faces.Add(c); faces.Add(b); faces.Add(d); faces.Add(c); }

        /// <summary>A spot that faces the camera; `turn` in radians.</summary>
        public void Spot(Vector3 p, float width, float height, Color c, float a, Form f, float turn = 0f, float seed = 0f)
        {
            if (a <= .003f || at.Count > Most) return;
            float cos = Mathf.Cos(turn), sin = Mathf.Sin(turn);
            Vector3 x = (right * cos + up * sin) * (width / 2f), y = (up * cos - right * sin) * (height / 2f);
            int i = Point(p - x - y, c, a, -1, -1, f, seed);
            Point(p + x - y, c, a, 1, -1, f, seed); Point(p - x + y, c, a, -1, 1, f, seed); Point(p + x + y, c, a, 1, 1, f, seed);
            Quad(i, i + 1, i + 2, i + 3);
        }

        /// <summary>A spot lying on the ground.</summary>
        public void Flat(Vector3 p, float wide, float deep, Color c, float a, Form f, float seed = 0f)
        {
            if (a <= .003f || at.Count > Most) return;
            Vector3 x = Vector3.right * (wide / 2f), y = Vector3.forward * (deep / 2f);
            int i = Point(p - x - y, c, a, -1, -1, f, seed);
            Point(p + x - y, c, a, 1, -1, f, seed); Point(p - x + y, c, a, -1, 1, f, seed); Point(p + x + y, c, a, 1, 1, f, seed);
            Quad(i, i + 1, i + 2, i + 3);
        }

        /// <summary>A cut through the air: a long thin lens across `along`, facing the camera.</summary>
        public void Lens(Vector3 p, Vector3 along, float half, float width, Color c, float a)
        {
            if (a <= .003f || at.Count > Most) return;
            var side = Vector3.Cross(eye - p, along).normalized * width; const int rows = 13;
            int first = at.Count;
            for (int i = 0; i < rows; i++)
            {
                float u = i / (rows - 1f) * 2f - 1f, k = 1f - u * u;
                Point(p + along * (half * u) - side * k, c, a, 0, 0, Form.Full, 0); Point(p + along * (half * u) + side * k, c, a, 0, 0, Form.Full, 0);
                if (i > 0) Quad(first + 2 * i - 2, first + 2 * i - 1, first + 2 * i, first + 2 * i + 1);
            }
        }

        /// <summary>A splinter along a direction, pointed at both ends.</summary>
        public void Splinter(Vector3 p, Vector3 along, float half, float width, Color c, float a)
        {
            if (at.Count > Most) return;
            var side = Vector3.Cross(eye - p, along);
            if (side.sqrMagnitude < 1e-8f) return;
            side = side.normalized * width;
            int i = Point(p - along * half, c, a, 0, 0, Form.Full, 0);
            Point(p - side, c, a, 0, 0, Form.Full, 0); Point(p + side, c, a, 0, 0, Form.Full, 0); Point(p + along * half, c, a, 0, 0, Form.Full, 0);
            Quad(i, i + 1, i + 2, i + 3);
        }

        /// <summary>
        /// A ribbon along <see cref="way"/>, turned towards the camera or, if `surface`, lying on the surface that
        /// <see cref="face"/> is the normal of. `soft` is the share of the half width over which the edges fade.
        /// </summary>
        public void Ribbon(int rows, Color c, float strength, float soft, bool surface = false)
        {
            if (rows < 2 || strength <= .003f || at.Count > Most) return;
            int first = at.Count;
            var f = soft > 0f ? Form.Soft : Form.Full;
            for (int i = 0; i < rows; i++)
            {
                var along = way[Mathf.Min(rows - 1, i + 1)] - way[Mathf.Max(0, i - 1)];
                var side = Vector3.Cross(surface ? face[i] : eye - way[i], along);
                side = side.sqrMagnitude < 1e-12f ? Vector3.zero : side.normalized * wide[i];
                Point(way[i] - side, c, cover[i] * strength, -1, 0, f, soft);
                Point(way[i] + side, c, cover[i] * strength, 1, 0, f, soft);
                if (i > 0) Quad(first + 2 * i - 2, first + 2 * i - 1, first + 2 * i, first + 2 * i + 1);
            }
        }

        /// <summary>A flat ring in the plane of x and y (their lengths are the outer radii).</summary>
        public void Ring(Vector3 p, Vector3 x, Vector3 y, float inner, Color c, float a, float soft = 0f, int parts = 48)
        {
            if (a <= .003f || at.Count > Most) return;
            int first = at.Count;
            var f = soft > 0f ? Form.Soft : Form.Full;
            for (int i = 0; i <= parts; i++)
            {
                float w = i * Mathf.PI * 2f / parts;
                var d = x * Mathf.Cos(w) + y * Mathf.Sin(w);
                Point(p + d * inner, c, a, -1, 0, f, soft); Point(p + d, c, a, 1, 0, f, soft);
                if (i > 0) Quad(first + 2 * i - 2, first + 2 * i - 1, first + 2 * i, first + 2 * i + 1);
            }
        }

        /// <summary>A quarter patch between four corners, each pair with its own cover (light that fades upwards, signs).</summary>
        public void Patch(Vector3 a0, Vector3 a1, Vector3 b0, Vector3 b1, Color c, float low, float high)
        {
            if (at.Count > Most) return;
            int i = Point(a0, c, low, 0, 0, Form.Full, 0);
            Point(a1, c, low, 0, 0, Form.Full, 0); Point(b0, c, high, 0, 0, Form.Full, 0); Point(b1, c, high, 0, 0, Form.Full, 0);
            Quad(i, i + 1, i + 2, i + 3);
        }
    }

    /// <summary>The solid counterpart: many small parts (chain links, coins) of one material in one mesh per frame.</summary>
    public sealed class SolidBrush
    {
        /// <summary>A part as plain arrays, so placing it needs no access to the mesh.</summary>
        public sealed class Part
        {
            public readonly Vector3[] v, n; public readonly int[] t;
            public Part(Mesh m) { v = m.vertices; n = m.normals; t = m.triangles; }
        }

        readonly List<Vector3> at = new(4096), normal = new(4096);
        readonly List<Vector2> uv = new(4096);
        readonly List<int> faces = new(12288);
        readonly Mesh mesh;
        readonly GameObject view;
        public readonly Material material;

        public SolidBrush(string name, Material material, bool shadows = true)
        {
            this.material = material;
            mesh = new Mesh { name = name, indexFormat = IndexFormat.UInt32 };
            mesh.MarkDynamic();
            view = Kit.Part(null, name, mesh, material, Vector3.zero, Vector3.one, shadows);
            view.SetActive(false);
        }

        public void Begin() { at.Clear(); normal.Clear(); uv.Clear(); faces.Clear(); }
        /// <summary>For good; the material belongs to somebody else.</summary>
        public void Dispose() { if (view) { view.SetActive(false); Object.Destroy(view); } Object.Destroy(mesh); }

        /// <summary>A round body along a course of points.</summary>
        public void Tube(Vector3[] way, float[] wide, int rows, int sides = 7)
        {
            int first = at.Count; var side = Vector3.zero;
            for (int i = 0; i < rows; i++)
            {
                var along = (way[Mathf.Min(rows - 1, i + 1)] - way[Mathf.Max(0, i - 1)]).normalized;
                side = (i == 0 ? Vector3.Cross(along, Mathf.Abs(along.y) < .9f ? Vector3.up : Vector3.right) : Vector3.ProjectOnPlane(side, along)).normalized;
                var other = Vector3.Cross(along, side);
                for (int k = 0; k < sides; k++) { float a = k * Mathf.PI * 2f / sides; var n = side * Mathf.Cos(a) + other * Mathf.Sin(a); at.Add(way[i] + n * wide[i]); normal.Add(n); uv.Add(new Vector2(.5f, .5f)); }
            }
            for (int i = 0; i < rows - 1; i++)
                for (int k = 0; k < sides; k++) { int a = first + i * sides + k, b = first + i * sides + (k + 1) % sides; faces.Add(a); faces.Add(b); faces.Add(a + sides); faces.Add(b); faces.Add(b + sides); faces.Add(a + sides); }
        }

        int Corner(Vector3 p, Vector3 n) { at.Add(p); normal.Add(n); uv.Add(new Vector2(.5f, .5f)); return at.Count - 1; }

        /// <summary>A drop in flight, drawn out along its way: eight faces, cheap enough for thousands.</summary>
        public void Drop(Vector3 p, Vector3 along, float wide, float half)
        {
            var side = Vector3.Cross(along, Mathf.Abs(along.y) < .9f ? Vector3.up : Vector3.right).normalized; var other = Vector3.Cross(along, side);
            int a = Corner(p + along * half, along); Corner(p + side * wide, side); Corner(p + other * wide, other); Corner(p - side * wide, -side); Corner(p - other * wide, -other); int z = Corner(p - along * half, -along);
            for (int i = 0; i < 4; i++) { int b = a + 1 + i, c = a + 1 + (i + 1) % 4; faces.Add(a); faces.Add(b); faces.Add(c); faces.Add(z); faces.Add(c); faces.Add(b); }
        }

        /// <summary>A drop that has landed: a flat spot on the ground.</summary>
        public void Blot(Vector3 p, float x, float z)
        {
            int first = Corner(p + new Vector3(x, 0f, 0f), Vector3.up);
            for (int i = 1; i < 7; i++) { float a = i * Mathf.PI * 2f / 7f; Corner(p + new Vector3(Mathf.Cos(a) * x, 0f, Mathf.Sin(a) * z), Vector3.up); }
            for (int i = 1; i < 6; i++) { faces.Add(first); faces.Add(first + i + 1); faces.Add(first + i); }
        }

        public void Add(Part part, in Matrix4x4 m)
        {
            int first = at.Count;
            for (int i = 0; i < part.v.Length; i++)
            {
                at.Add(m.MultiplyPoint3x4(part.v[i]));
                normal.Add(m.MultiplyVector(part.n[i]));
                uv.Add(new Vector2(.5f, .5f));
            }
            // A mirrored part would show its inside.
            if (m.determinant >= 0f) foreach (int i in part.t) faces.Add(first + i);
            else for (int i = 0; i < part.t.Length; i += 3) { faces.Add(first + part.t[i]); faces.Add(first + part.t[i + 2]); faces.Add(first + part.t[i + 1]); }
        }

        public void End()
        {
            view.SetActive(faces.Count > 0);
            if (faces.Count == 0) return;
            mesh.Clear();
            mesh.SetVertices(at); mesh.SetNormals(normal); mesh.SetUVs(0, uv); mesh.SetTriangles(faces, 0, false);
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 60f);
        }
    }
}

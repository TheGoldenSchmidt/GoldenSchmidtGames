using System.Collections.Generic;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// Broken ground under a heavy blow (Meteorhammer, "Nägel mit Köpfen"): dark cracks, slabs pushed up around
    /// the middle, stones that fly and stay where they land, a shock ring. A function of its age, so every device
    /// shows the same; reduced motion shows the broken ground at once, without stones and ring.
    /// </summary>
    sealed class Crater
    {
        const float Gravity = 9.81f;
        struct Slab { public Transform t; public Vector2 dir; public float reach, height; }
        struct Rock { public Transform t; public Vector3 v, spin; public float size; }

        readonly GameObject root;
        readonly Transform cracks, ring;
        readonly List<Slab> slabs = new();
        readonly List<Rock> rocks = new();

        public Crater(Transform parent, int seed)
        {
            root = new GameObject("Krater");
            root.transform.SetParent(parent, false);
            float Rnd(int i, int k) { float v = Mathf.Sin((i + seed * 17) * 127.1f + k * 311.7f) * 43758.547f; return v - Mathf.Floor(v); }
            cracks = Part(root.transform, "Risse", Star(Rnd), Toon(Palette.Crust, 0f), Vector3.zero, Vector3.one, false).transform;
            var stone = Toon(Color.Lerp(Palette.StoneShadow, Palette.Stone, 0.22f), 1.1f);
            for (int i = 0; i < 9; i++)
            {
                float a = (i + 0.35f * Rnd(i, 1)) / 9f * Mathf.PI * 2f;
                var t = Prim(PrimitiveType.Cube, root.transform, Color.white, Vector3.zero, Vector3.one).transform;
                t.GetComponent<Renderer>().sharedMaterial = stone;
                t.name = "Platte";
                t.localScale = new Vector3(0.34f + 0.2f * Rnd(i, 2), 0.13f + 0.08f * Rnd(i, 3), 0.3f + 0.16f * Rnd(i, 4));
                t.localRotation = Quaternion.Euler(0f, -a * Mathf.Rad2Deg, 0f) * Quaternion.Euler(0f, 0f, 20f + 18f * Rnd(i, 5)) * Quaternion.Euler(0f, 30f * Rnd(i, 6) - 15f, 0f);
                slabs.Add(new Slab { t = t, dir = new Vector2(Mathf.Cos(a), Mathf.Sin(a)), reach = 0.72f + 0.2f * Rnd(i, 7), height = 0.05f + 0.1f * Rnd(i, 8) });
            }
            var rock = Ico();
            for (int i = 0; i < 14; i++)
            {
                float a = Rnd(i, 11) * Mathf.PI * 2f, wide = 0.5f + 1.6f * Rnd(i, 12), size = 0.025f + 0.045f * Rnd(i, 13);
                rocks.Add(new Rock { t = Part(root.transform, "Stein", rock, stone, Vector3.zero, Vector3.one * size, false).transform, size = size,
                    v = new Vector3(Mathf.Cos(a) * wide, 1.6f + 2.6f * Rnd(i, 14), Mathf.Sin(a) * wide * 0.6f), spin = new Vector3(400f * Rnd(i, 15), 0f, 700f * (Rnd(i, 16) - 0.5f)) });
            }
            ring = Part(root.transform, "Druckwelle", Torus(1f, 0.035f, 40, 4), Toon(Palette.Paper, 0f, 0f, Palette.Paper * 0.8f), Vector3.zero, Vector3.one, false).transform;
            Hide();
        }

        /// <summary>Jagged wedges around a ragged middle (radius 1), flat on the ground.</summary>
        static Mesh Star(System.Func<int, int, float> rnd)
        {
            const int arms = 9;
            var points = new List<Vector3> { Vector3.zero }; var tris = new List<int>();
            for (int i = 0; i < arms; i++)
            {
                float a = (i + 0.3f * rnd(i, 21)) / arms * Mathf.PI * 2f, reach = 1.25f + 0.9f * rnd(i, 22), wide = 0.16f + 0.08f * rnd(i, 23), low = 0.5f + 0.12f * rnd(i, 24);
                foreach (var (angle, r) in new[] { (a - wide, low), (a - wide * 0.32f, reach * 0.55f), (a + 0.05f, reach), (a + wide * 0.3f, reach * 0.5f), (a + wide * 1.1f, low) })
                    points.Add(new Vector3(Mathf.Cos(angle) * r, 0f, Mathf.Sin(angle) * r));
            }
            for (int i = 1; i < points.Count; i++) tris.AddRange(new[] { 0, i + 1 < points.Count ? i + 1 : 1, i });
            var mesh = new Mesh { name = "Risse", vertices = points.ToArray(), triangles = tris.ToArray() };
            NeutralUv(mesh); mesh.RecalculateNormals(); mesh.RecalculateBounds();
            return mesh;
        }

        public void Hide() => root.SetActive(false);

        static float Out(float u) { u = 1f - Mathf.Clamp01(u); return 1f - u * u * u; }

        /// <summary>The crater `age` seconds after the blow; `size` is the radius of the broken ground (m), `stay` 0 closes it again.</summary>
        public void Draw(Vector3 at, float size, float age, float stay = 1f)
        {
            root.SetActive(age >= 0f && stay > 0.01f);
            if (!root.activeSelf) return;
            bool calm = Fx.Reduced;
            root.transform.position = new Vector3(at.x, 0f, at.z);
            float open = calm ? 1f : Out(age / 0.09f);
            cracks.localPosition = new Vector3(0f, 0.012f, 0f);
            cracks.localScale = new Vector3(size, 1f, size * 0.8f) * Mathf.Max(0.01f, open * stay);
            foreach (var s in slabs)
            {
                float up = calm ? 1f : Out(age / 0.1f), hop = calm ? 0f : 0.22f * Mathf.Sin(Mathf.Clamp01(age / 0.22f) * Mathf.PI);
                s.t.localPosition = new Vector3(s.dir.x * s.reach * size, (s.height * up + hop) * size - 0.2f * (1f - up * stay), s.dir.y * s.reach * size * 0.8f);
                if (s.t.parent) s.t.gameObject.SetActive(up * stay > 0.05f);
            }
            for (int i = 0; i < rocks.Count; i++)
            {
                var r = rocks[i];
                r.t.gameObject.SetActive(!calm && stay > 0.5f);
                float land = (r.v.y + Mathf.Sqrt(r.v.y * r.v.y + 2f * Gravity * 0.02f)) / Gravity, k = Mathf.Min(age, land);
                r.t.localPosition = new Vector3(r.v.x * k, Mathf.Max(r.size * 0.5f, r.v.y * k - Gravity / 2f * k * k), r.v.z * k);
                r.t.localRotation = Quaternion.Euler(r.spin * k);
            }
            float w = age / 0.34f;
            ring.gameObject.SetActive(!calm && w < 1f);
            if (w < 1f) { ring.localPosition = new Vector3(0f, 0.03f, 0f); float g = size * (0.6f + 2.6f * Out(w)); ring.localScale = new Vector3(g, 1f - w, g * 0.7f); }
        }
    }
}

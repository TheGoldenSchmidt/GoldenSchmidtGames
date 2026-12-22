using System;
using System.Collections.Generic;
using UnityEngine;

namespace GSG
{
    /// <summary>A body box of the hit view in field metres; <c>kind</c>: "body", "guard", "inv" or "last".</summary>
    [Serializable] public class OnlineHitBox { public float x0, y0, x1, y1; public string kind = "", fighter; }
    /// <summary>A hit circle of the hit view in field metres; <c>kind</c>: "hit" or "last".</summary>
    [Serializable] public class OnlineHitCircle { public float x, y, r; public string kind = "", fighter; }
    /// <summary>Bridge message "debug" of the app's fight training: the rules' shapes at the current step (empty = off).</summary>
    [Serializable] public class OnlineHitView { public bool paused; public OnlineHitBox[] boxes; public OnlineHitCircle[] circles; }

    /// <summary>A fight scene that draws the training's hit view.</summary>
    public interface IOnlineHitView
    {
        void OnHitView(OnlineHitView view);
    }

    /// <summary>
    /// Hit view of the fight training (Super Schulterkampf, Golden Kombat): body boxes, active hit circles
    /// and the last contact, drawn in front of the figures in the field plane (field x, y = world x, y).
    /// The app sends the shapes from the rules' own functions, the same data as the web overlay; nothing
    /// is computed here. Outlines only, pooled, no shadows.
    /// </summary>
    public sealed class HitView
    {
        /// <summary>In front of the figures (they stand at z = 0, the camera looks along +z).</summary>
        const float Z = -0.8f, Line = 0.045f;
        static Mesh cube;
        /// <summary>One ring mesh per radius (cm): the line stays equally thick for every circle.</summary>
        static readonly Dictionary<int, Mesh> ringMeshes = new();
        readonly Transform root;
        readonly List<(Transform t, Renderer r, string kind)> bars = new(), rings = new();

        /// <summary>A root of its own in the game scene (world space, unscaled); it goes with the scene.</summary>
        public HitView() => root = new GameObject("Trefferbild").transform;

        static Color ColorOf(string kind) => kind switch
        {
            "hit" => new Color(1f, 0.23f, 0.36f),
            "guard" => new Color(0.34f, 0.89f, 0.8f),
            "inv" => new Color(0.93f, 0.95f, 1f),
            "last" => new Color(1f, 0.89f, 0.31f),
            _ => new Color(0.62f, 0.84f, 1f)
        };

        static Material MaterialOf(string kind)
        {
            var c = ColorOf(kind);
            return Kit.Toon(c, 0f, 0f, c * 0.9f);
        }

        // Active shapes share the owner's visual offset. Historical contact stays at impact.
        readonly List<(Transform part, Vector3 at, string fighter)> moving = new();

        public void Follow(string id, float dx, float dy)
        {
            foreach (var (part, at, fighter) in moving)
                if (fighter == id) part.position = at + new Vector3(dx, dy, 0);
        }

        public void Show(OnlineHitView view)
        {
            moving.Clear();
            int b = 0, c = 0;
            if (view?.boxes != null)
                foreach (var box in view.boxes)
                {
                    float w = box.x1 - box.x0, h = box.y1 - box.y0, mx = (box.x0 + box.x1) / 2f, my = (box.y0 + box.y1) / 2f;
                    Bar(b++, box.kind, new Vector3(mx, box.y0, Z), new Vector3(w + Line, Line, Line));
                    Bar(b++, box.kind, new Vector3(mx, box.y1, Z), new Vector3(w + Line, Line, Line));
                    Bar(b++, box.kind, new Vector3(box.x0, my, Z), new Vector3(Line, h + Line, Line));
                    Bar(b++, box.kind, new Vector3(box.x1, my, Z), new Vector3(Line, h + Line, Line));
                    if (!string.IsNullOrEmpty(box.fighter))
                        for (int i = b - 4; i < b; i++) moving.Add((bars[i].t, bars[i].t.position, box.fighter));
                }
            if (view?.circles != null)
                foreach (var circle in view.circles)
                {
                    Ring(c, circle);
                    if (!string.IsNullOrEmpty(circle.fighter)) moving.Add((rings[c].t, rings[c].t.position, circle.fighter));
                    c++;
                }
            for (int i = b; i < bars.Count; i++) bars[i].t.gameObject.SetActive(false);
            for (int i = c; i < rings.Count; i++) rings[i].t.gameObject.SetActive(false);
        }

        void Bar(int i, string kind, Vector3 at, Vector3 size)
        {
            if (!cube)
            {
                var probe = GameObject.CreatePrimitive(PrimitiveType.Cube);
                cube = probe.GetComponent<MeshFilter>().sharedMesh;
                UnityEngine.Object.Destroy(probe);
            }
            if (i == bars.Count) bars.Add(Make("Kante", cube));
            Place(bars, i, kind, at, size, Quaternion.identity);
        }

        void Ring(int i, OnlineHitCircle circle)
        {
            int cm = Mathf.Max(5, Mathf.RoundToInt(circle.r * 100f));
            if (!ringMeshes.TryGetValue(cm, out var mesh) || !mesh) ringMeshes[cm] = mesh = Kit.Torus(cm / 100f, Line / 2f, 40, 6);
            if (i == rings.Count) rings.Add(Make("Trefferkreis", mesh));
            rings[i].t.GetComponent<MeshFilter>().sharedMesh = mesh;
            // The torus lies in x-z; turned by 90° about x it faces the camera.
            Place(rings, i, circle.kind, new Vector3(circle.x, circle.y, Z), Vector3.one, Quaternion.Euler(90f, 0f, 0f));
        }

        (Transform, Renderer, string) Make(string name, Mesh mesh)
        {
            var go = Kit.Part(root, name, mesh, MaterialOf(""), Vector3.zero, Vector3.one, false);
            return (go.transform, go.GetComponent<Renderer>(), "");
        }

        static void Place(List<(Transform t, Renderer r, string kind)> pool, int i, string kind, Vector3 at, Vector3 scale, Quaternion turn)
        {
            var (t, r, was) = pool[i];
            if (was != kind) { r.sharedMaterial = MaterialOf(kind); pool[i] = (t, r, kind); }
            t.gameObject.SetActive(true);
            t.position = at;
            t.rotation = turn;
            t.localScale = scale;
        }
    }
}

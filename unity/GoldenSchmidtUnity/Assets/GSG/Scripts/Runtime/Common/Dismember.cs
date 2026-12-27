using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

namespace GSG
{
    public enum Piece { Head, Chest, Belly, ArmL, ArmR, ForearmL, ForearmR, ThighL, ThighR, ShinL, ShinR }

    /// <summary>
    /// Takes a figure apart (web: src/three/dismember.ts): head, chest, belly, arms and legs come off at given moments.
    /// Every triangle belongs to the part its corners hang on most. What stays keeps its skeleton and gets caps of flesh
    /// and bone on the cuts; what comes off is frozen in the pose it had and flies on by itself. <see cref="Set"/> shows
    /// the figure as it is at a moment, <see cref="Dispose"/> gives it back whole. The slow part, finding the seams, runs
    /// mesh by mesh (<see cref="Step"/>) before the scene and needs no pose.
    /// </summary>
    public sealed class Dismember
    {
        public static readonly int Count = Enum.GetValues(typeof(Piece)).Length;
        public struct Cut { public float at; public Piece[] pieces; }

        /// <summary>A part that has come off; places and directions in the numbers of the scene.</summary>
        public sealed class Fragment
        {
            public Piece piece; public float at; public Transform body;
            /// <summary>Middle at the moment it came off; longest direction and half its length.</summary>
            public Vector3 from, along; public float reach;
            internal readonly List<Vector3> points = new();
            /// <summary>Height of the middle above the lowest point when the piece is turned like this.</summary>
            public float Low(Quaternion turn) { float least = 0f; foreach (var p in points) least = Mathf.Min(least, (turn * p).y); return -least; }
            public void Put(Vector3 p, Quaternion q) => WebSpace.Put(body, p, q, Vector3.one);
        }

        sealed class Source
        {
            public SkinnedMeshRenderer skin; public Mesh full, own;
            /// <summary>Corners per submesh and piece; shares of the pieces in every corner.</summary>
            public List<int>[][] tris; public float[] share;
        }
        sealed class Rigid { public Renderer view; public MeshFilter filter; public Mesh full, own; public Piece piece; }
        sealed class Lid { public Piece own, other; public SkinnedMeshRenderer skin; public Mesh mesh; }

        readonly Cut[] cuts; readonly bool glows;
        readonly Queue<SkinnedMeshRenderer> waiting = new();
        readonly List<Source> sources = new(); readonly List<Rigid> rigid = new(); readonly List<Lid> lids = new();
        readonly List<Object> made = new(); readonly List<GameObject> things = new();
        readonly Dictionary<(Piece, Piece), float> joints = new();
        readonly System.Random random = new(911); readonly Material raw; Mesh baked; int state = -1; bool worn;
        public readonly List<Fragment> fragments = new();

        public Dismember(Transform figure, IEnumerable<Cut> cuts, bool glows)
        {
            this.cuts = cuts.OrderBy(c => c.at).ToArray(); this.glows = glows;
            raw = Own(new Material(Kit.Toon(Color.white, 0f, .35f)) { name = "Schnitt" }); raw.SetFloat("_VertexColor", 1f); raw.SetFloat("_Cull", 0f);
            if (glows) raw.SetColor("_EmissionColor", Palette.Molten.linear * .55f);
            foreach (var r in figure.GetComponentsInChildren<Renderer>())
            {
                if (r is SkinnedMeshRenderer s) { if (s.sharedMesh && s.sharedMesh.isReadable) waiting.Enqueue(s); }
                else if (r is MeshRenderer && r.TryGetComponent<MeshFilter>(out var f) && f.sharedMesh) rigid.Add(new Rigid { view = r, filter = f, full = f.sharedMesh, piece = PieceOf(r.transform.parent) });
            }
        }

        T Own<T>(T thing) where T : Object { made.Add(thing); return thing; }
        float Dice() => (float)random.NextDouble();

        /// <summary>Whether every part of the figure is still there; a figure that swapped its model needs a new one.</summary>
        public bool Fits => sources.All(s => s.skin) && rigid.All(r => r.view) && waiting.All(s => s);
        public bool Ready => waiting.Count == 0;
        /// <summary>Finds the seams of the next mesh.</summary>
        public void Step() { if (waiting.Count > 0) Split(waiting.Dequeue()); }

        /// <summary>Half the width of the cut between two pieces (m), 0 without one.</summary>
        public float Wide(Piece a, Piece b) => joints.TryGetValue(a < b ? (a, b) : (b, a), out float w) ? w : 0f;

        // ---- which bone belongs to which piece ----------------------------------------------------------

        /// <summary>The piece a bone belongs to; loose things (capes, straps) go with what they hang on.</summary>
        public static Piece PieceOf(Transform bone)
        {
            for (var b = bone; b; b = b.parent) if (Named(b.name.Replace(".", "")) is { } piece) return piece;
            return Piece.Belly;
        }

        static Piece? Named(string n)
        {
            bool left = n.EndsWith("L") || n.EndsWith("_l");
            bool Is(params string[] starts) => starts.Any(s => n.StartsWith(s, StringComparison.Ordinal));
            if (n is "neck_01" or "Head" or "Neck") return Piece.Head;
            if (Is("upperarm_", "UpperArm")) return left ? Piece.ArmL : Piece.ArmR;
            if (Is("lowerarm_", "LowerArm", "hand_", "index_", "middle_", "pinky_", "ring_", "thumb_") || n is "HandL" or "HandR" or "ThumbL" or "ThumbR" or "FingersL" or "FingersR") return left ? Piece.ForearmL : Piece.ForearmR;
            if (Is("thigh_", "UpperLeg")) return left ? Piece.ThighL : Piece.ThighR;
            if (Is("calf_", "LowerLeg", "foot_", "ball_") || n is "FootL" or "FootR" or "ToesL" or "ToesR") return left ? Piece.ShinL : Piece.ShinR;
            if (n is "pelvis" or "spine_01" or "Hips" or "Spine") return Piece.Belly;
            if (Is("spine_", "clavicle_", "Chest", "UpperChest") || n is "ShoulderL" or "ShoulderR") return Piece.Chest;
            return null;
        }

        // ---- seams and caps -----------------------------------------------------------------------------

        /// <summary>Profile of a cut from its rim to its middle: distance from the middle, height, flesh (0) or bone (1), shade. The bone sticks out by one.</summary>
        static readonly (float r, float high, bool white, float tone)[] Profile = { (1f, 0f, false, .8f), (.84f, .10f, false, 1.15f), (.58f, .05f, false, .55f), (.30f, .12f, false, .8f), (.24f, .12f, true, .8f), (.20f, 1f, true, 1f), (0f, 1.08f, true, .7f) };
        /// <summary>How far the bone sticks out, in half widths of the cut: outer pieces drag a long splinter along, the body keeps a stump.</summary>
        static float Splinter(Piece own, Piece other) => own == Piece.Head ? .1f : other == Piece.Head ? .35f : own >= Piece.ArmL && own > other ? .95f : .42f;

        float When(Piece p) { foreach (var c in cuts) if (c.pieces.Contains(p)) return c.at; return float.PositiveInfinity; }

        /// <summary>
        /// The weights as the renderer counts them. glTFast scales the bones the quality level uses up to 1 and leaves the
        /// others as they were, so the four of a loaded figure can add up to more: whatever goes beyond 1 is not in use.
        /// </summary>
        static BoneWeight Whole(BoneWeight w)
        {
            float left = 1f; float Take(float x) { x = Mathf.Min(x, left); left -= x; return x < 1e-4f ? 0f : x; }
            w.weight0 = Take(w.weight0); w.weight1 = Take(w.weight1); w.weight2 = Take(w.weight2); w.weight3 = Take(w.weight3);
            return w;
        }

        void Split(SkinnedMeshRenderer skin)
        {
            var mesh = skin ? skin.sharedMesh : null; if (!mesh) return;
            var pos = mesh.vertices; var weights = Array.ConvertAll(mesh.boneWeights, Whole); var bones = skin.bones; int n = pos.Length;
            if (weights.Length != n || bones.Length == 0) return;
            var of = bones.Select(b => (int)PieceOf(b)).ToArray(); var share = new float[n * Count];
            for (int v = 0; v < n; v++)
            {
                var w = weights[v]; int at = v * Count;
                share[at + of[w.boneIndex0]] += w.weight0; share[at + of[w.boneIndex1]] += w.weight1; share[at + of[w.boneIndex2]] += w.weight2; share[at + of[w.boneIndex3]] += w.weight3;
            }
            // Corners at one place belong together, whatever seam lies between them.
            var weld = new Dictionary<long, int>(n); var same = new int[n];
            for (int v = 0; v < n; v++)
            {
                var p = pos[v]; long key = ((long)Mathf.RoundToInt(p.x * 2e4f) & 0x1fffff) << 42 | ((long)Mathf.RoundToInt(p.y * 2e4f) & 0x1fffff) << 21 | (long)Mathf.RoundToInt(p.z * 2e4f) & 0x1fffff;
                if (weld.TryGetValue(key, out int first)) same[v] = first; else { weld[key] = v; same[v] = v; }
            }
            int subs = mesh.subMeshCount; var tris = new List<int>[subs][]; var touch = new int[n]; var middle = new Vector3[Count]; var many = new int[Count]; var lists = new int[subs][]; var pieces = new byte[subs][];
            for (int s = 0; s < subs; s++)
            {
                tris[s] = new List<int>[Count]; for (int q = 0; q < Count; q++) tris[s][q] = new List<int>();
                var list = lists[s] = mesh.GetTopology(s) == MeshTopology.Triangles ? mesh.GetTriangles(s) : Array.Empty<int>(); var own = pieces[s] = new byte[list.Length / 3];
                for (int i = 0; i + 2 < list.Length; i += 3)
                {
                    int a = list[i], b = list[i + 1], c = list[i + 2], best = 0; float most = -1f;
                    for (int q = 0; q < Count; q++) { float sum = share[a * Count + q] + share[b * Count + q] + share[c * Count + q]; if (sum > most) { most = sum; best = q; } }
                    own[i / 3] = (byte)best; var to = tris[s][best]; to.Add(a); to.Add(b); to.Add(c);
                    middle[best] += pos[a] + pos[b] + pos[c]; many[best] += 3; int bit = 1 << best; touch[same[a]] |= bit; touch[same[b]] |= bit; touch[same[c]] |= bit;
                }
            }
            // Edges between two pieces; both ends of one touch more than one piece.
            var edges = new Dictionary<long, int>(); var seams = new SortedDictionary<int, Dictionary<int, List<int>>>();
            bool Shared(int v) => (touch[v] & (touch[v] - 1)) != 0;
            for (int s = 0; s < subs; s++)
                for (int i = 0; i + 2 < lists[s].Length; i += 3)
                {
                    int own = pieces[s][i / 3];
                    for (int k = 0; k < 3; k++)
                    {
                        int a = same[lists[s][i + k]], b = same[lists[s][i + (k + 1) % 3]]; if (a == b || !Shared(a) || !Shared(b)) continue;
                        long key = a < b ? (long)a << 32 | (uint)b : (long)b << 32 | (uint)a;
                        if (!edges.TryGetValue(key, out int first)) { edges[key] = own; continue; }
                        if (first == own) continue;
                        int pair = Mathf.Min(first, own) * 100 + Mathf.Max(first, own); if (!seams.TryGetValue(pair, out var next)) seams[pair] = next = new Dictionary<int, List<int>>();
                        Join(next, a, b); Join(next, b, a);
                    }
                }
            var source = new Source { skin = skin, full = mesh, own = Own(Object.Instantiate(mesh)), tris = tris, share = share }; source.own.name = mesh.name + " (geteilt)"; source.own.MarkDynamic();
            sources.Add(source);
            var bind = mesh.bindposes;
            foreach (var (pair, next) in seams)
            {
                Piece a = (Piece)(pair / 100), b = (Piece)(pair % 100); if (float.IsInfinity(When(a)) && float.IsInfinity(When(b))) continue;
                Caps(skin, pos, weights, bind, next, a, b, middle[(int)b] / Mathf.Max(1, many[(int)b]) - middle[(int)a] / Mathf.Max(1, many[(int)a]));
            }
        }

        static void Join(Dictionary<int, List<int>> next, int a, int b) { if (!next.TryGetValue(a, out var l)) next[a] = l = new List<int>(2); l.Add(b); }

        void Caps(SkinnedMeshRenderer skin, Vector3[] pos, BoneWeight[] weights, Matrix4x4[] bind, Dictionary<int, List<int>> next, Piece a, Piece b, Vector3 across)
        {
            var seen = new HashSet<int>(); var built = new[] { (own: a, other: b, side: 1f, v: new List<Vector3>(), c: new List<Color>(), w: new List<BoneWeight>(), t: new List<int>()), (own: b, other: a, side: -1f, v: new List<Vector3>(), c: new List<Color>(), w: new List<BoneWeight>(), t: new List<int>()) };
            Color flesh = Palette.Hex(glows ? "#7a1c08" : "#9c1a1c").linear, bone = Palette.Hex("#f1dfc0").linear;
            foreach (int start in next.Keys)
            {
                if (!seen.Add(start)) continue;
                var loop = new List<int> { start };
                for (int v = start; ;) { int to = -1; foreach (int w in next[v]) if (!seen.Contains(w)) { to = w; break; } if (to < 0) break; loop.Add(to); seen.Add(to); v = to; }
                if (loop.Count < 6) continue;
                int count = loop.Count; var center = Vector3.zero; foreach (int v in loop) center += pos[v]; center /= count;
                float wide = loop.Average(v => Vector3.Distance(pos[v], center));
                // The cut faces from one piece to the other.
                var normal = Vector3.zero; for (int i = 0; i < count; i++) normal += Vector3.Cross(pos[loop[i]] - center, pos[loop[(i + 1) % count]] - center);
                // Vector3.normalized gives up below 1e-5: these areas are square millimetres.
                normal = normal.sqrMagnitude < 1e-16f ? across.normalized : normal / normal.magnitude; if (Vector3.Dot(normal, across) < 0f) normal = -normal;
                int lead = weights[loop[0]].boneIndex0; float scale = skin.bones[lead] ? (skin.bones[lead].localToWorldMatrix * bind[lead]).lossyScale.x : 1f;
                joints[(a, b)] = Mathf.Max(Wide(a, b), wide * Mathf.Abs(scale));
                foreach (var cap in built)
                {
                    int from = cap.v.Count; float far = Splinter(cap.own, cap.other); var torn = loop.Select(_ => Dice()).ToArray();
                    foreach (var (r, high, white, tone) in Profile)
                        for (int i = 0; i < count; i++)
                        {
                            float ragged = r < 1f && !white ? (torn[i] - .5f) * .22f : 0f, lift = wide * cap.side * (white && high >= 1f ? far * high * (1f - .22f * torn[i]) : high + ragged);
                            cap.v.Add(Vector3.LerpUnclamped(pos[loop[i]], center, 1f - r) + normal * lift); cap.w.Add(weights[loop[i]]);
                            var c = Color.Lerp(flesh, bone, white ? .92f - (torn[i] > .7f ? .45f : 0f) : 0f) * (tone * (.8f + .4f * torn[i])); c.a = 1f; cap.c.Add(c);
                        }
                    for (int r = 0; r + 1 < Profile.Length; r++)
                        for (int i = 0; i < count; i++) { int c = from + r * count + i, d = from + r * count + (i + 1) % count; cap.t.AddRange(new[] { c, d, c + count, d, d + count, c + count }); }
                }
            }
            foreach (var cap in built)
            {
                if (cap.t.Count == 0) continue;
                var mesh = Own(new Mesh { name = $"Schnitt {cap.own}-{cap.other}" }); mesh.SetVertices(cap.v); mesh.SetColors(cap.c); mesh.boneWeights = cap.w.ToArray(); mesh.bindposes = bind; mesh.SetTriangles(cap.t, 0);
                Kit.NeutralUv(mesh); mesh.RecalculateNormals(); mesh.RecalculateBounds();
                var thing = new GameObject(mesh.name) { layer = skin.gameObject.layer }; things.Add(thing); thing.SetActive(false);
                thing.transform.SetParent(skin.transform.parent, false); thing.transform.localPosition = skin.transform.localPosition; thing.transform.localRotation = skin.transform.localRotation; thing.transform.localScale = skin.transform.localScale;
                var lid = thing.AddComponent<SkinnedMeshRenderer>(); lid.sharedMesh = mesh; lid.bones = skin.bones; lid.rootBone = skin.rootBone; lid.sharedMaterial = raw; lid.updateWhenOffscreen = true; lid.localBounds = skin.localBounds;
                lids.Add(new Lid { own = cap.own, other = cap.other, skin = lid, mesh = mesh });
            }
        }

        // ---- the scene ----------------------------------------------------------------------------------

        /// <summary>The figure is posed: its corners in the numbers of the scene.</summary>
        Vector3[] Corners(Source s, WebSpace space, List<Vector3> normals = null)
        {
            baked ??= Own(new Mesh { name = "Abdruck" }); s.skin.BakeMesh(baked, true);
            var m = space.at.worldToLocalMatrix * s.skin.transform.localToWorldMatrix; var p = baked.vertices; for (int i = 0; i < p.Length; i++) p[i] = WebSpace.Flip(m.MultiplyPoint3x4(p[i]));
            if (normals != null) { normals.Clear(); foreach (var q in baked.normals) normals.Add(WebSpace.Flip(m.MultiplyVector(q).normalized)); }
            return p;
        }

        /// <summary>
        /// Where lines along +z first meet the posed skin; `null` for the ones that miss. `trunk`: only chest and belly count.
        /// </summary>
        public (Vector3 at, Vector3 normal)?[] Meet(WebSpace space, IReadOnlyList<Vector2> lines, float start, bool trunk = false)
        {
            var found = new (Vector3 at, Vector3 normal)?[lines.Count];
            foreach (var s in sources)
            {
                if (!s.skin || s.skin.forceRenderingOff) continue;
                var p = Corners(s, space);
                foreach (var sub in s.tris)
                    for (int q = 0; q < Count; q++)
                    {
                        if (trunk && (Piece)q is not (Piece.Chest or Piece.Belly)) continue;
                        var list = sub[q];
                        for (int i = 0; i < list.Count; i += 3)
                        {
                            Vector3 a = p[list[i]], b = p[list[i + 1]], c = p[list[i + 2]]; float low = Mathf.Min(a.x, Mathf.Min(b.x, c.x)), high = Mathf.Max(a.x, Mathf.Max(b.x, c.x)), under = Mathf.Min(a.y, Mathf.Min(b.y, c.y)), over = Mathf.Max(a.y, Mathf.Max(b.y, c.y));
                            for (int k = 0; k < lines.Count; k++)
                            {
                                var l = lines[k]; if (l.x < low || l.x > high || l.y < under || l.y > over) continue;
                                float area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y); if (Mathf.Abs(area) < 1e-12f) continue;
                                float u = ((l.x - a.x) * (c.y - a.y) - (c.x - a.x) * (l.y - a.y)) / area, v = ((b.x - a.x) * (l.y - a.y) - (l.x - a.x) * (b.y - a.y)) / area; if (u < 0f || v < 0f || u + v > 1f) continue;
                                float z = a.z + u * (b.z - a.z) + v * (c.z - a.z); if (z < start || found[k] is { } f && f.at.z <= z) continue;
                                var n = Vector3.Cross(b - a, c - a).normalized; found[k] = (new Vector3(l.x, l.y, z), n.z > 0f ? -n : n);
                            }
                        }
                    }
            }
            return found;
        }

        /// <summary>
        /// Notes in every corner where it is in the pose of now (xyz, around `middle`) and how far down a fluid reaches it that
        /// is poured over the head (w): along the body by height, out along the arms from the shoulders. For GSG/Ember.
        /// Returns the highest of them.
        /// </summary>
        public float Mark(WebSpace space, Vector3 middle, Vector3 shoulderL, Vector3 shoulderR)
        {
            while (!Ready) Step();
            var marks = new List<Vector4>(); float top = 0f;
            Vector4 At(Vector3 p, float left, float right)
            {
                float run = p.y; run = Mathf.Lerp(run, shoulderL.y - Vector3.Distance(p, shoulderL), left); run = Mathf.Lerp(run, shoulderR.y - Vector3.Distance(p, shoulderR), right);
                top = Mathf.Max(top, run);
                return new Vector4(p.x - middle.x, p.y, p.z - middle.z, run);
            }
            foreach (var s in sources)
            {
                var p = Corners(s, space); marks.Clear();
                for (int v = 0; v < p.Length; v++) { int at = v * Count; marks.Add(At(p[v], s.share[at + (int)Piece.ArmL] + s.share[at + (int)Piece.ForearmL], s.share[at + (int)Piece.ArmR] + s.share[at + (int)Piece.ForearmR])); }
                s.own.SetUVs(3, marks);
            }
            foreach (var r in rigid)
            {
                if (!r.full.isReadable) continue;
                r.own ??= Own(Object.Instantiate(r.full)); var m = space.at.worldToLocalMatrix * r.view.transform.localToWorldMatrix; marks.Clear();
                foreach (var v in r.full.vertices) marks.Add(At(WebSpace.Flip(m.MultiplyPoint3x4(v)), r.piece is Piece.ArmL or Piece.ForearmL ? 1f : 0f, r.piece is Piece.ArmR or Piece.ForearmR ? 1f : 0f));
                r.own.SetUVs(3, marks);
            }
            return top;
        }

        /// <summary>Freezes what comes off, in the pose of its moment. `sample` poses the figure; `look`: another skin for what has come off.</summary>
        public void Freeze(WebSpace space, Action<float> sample, Func<Material, Material> look = null)
        {
            while (!Ready) Step();
            var looks = new Dictionary<Material, Material>(); Material Look(Material m) { if (!m || look == null) return m; if (!looks.TryGetValue(m, out var l)) looks[m] = l = look(m); return l; }
            foreach (var cut in cuts)
            {
                sample(cut.at); var corners = sources.ConvertAll(s => { var n = new List<Vector3>(); return (p: Corners(s, space, n), n); });
                foreach (var piece in cut.pieces)
                {
                    var parts = new List<(List<Vector3> v, List<Vector3> n, List<Vector2> uv, List<Color> c, List<Vector4> mark, List<int>[] t, Material[] looks)>(); int q = (int)piece;
                    for (int i = 0; i < sources.Count; i++)
                    {
                        var s = sources[i]; if (s.skin.forceRenderingOff || s.tris.All(t => t[q].Count == 0)) continue;
                        parts.Add(Gather(corners[i].p, corners[i].n, s.full.uv, s.full.colors, Marks(s.own), s.tris.Select(t => t[q]).ToArray(), s.skin.sharedMaterials.Select(Look).ToArray()));
                    }
                    foreach (var lid in lids)
                    {
                        if (lid.own != piece) continue;
                        var v = lid.mesh.vertices; var n = lid.mesh.normals; var w = lid.mesh.boneWeights; var bones = lid.skin.bones; var bind = lid.mesh.bindposes; var m = bones.Select((b, k) => b ? space.at.worldToLocalMatrix * b.localToWorldMatrix * bind[k] : Matrix4x4.identity).ToArray();
                        for (int k = 0; k < v.Length; k++)
                        {
                            var o = w[k]; Vector3 Moved(Vector3 x, bool way) { Vector3 M(int b) => way ? m[b].MultiplyVector(x) : m[b].MultiplyPoint3x4(x); return M(o.boneIndex0) * o.weight0 + M(o.boneIndex1) * o.weight1 + M(o.boneIndex2) * o.weight2 + M(o.boneIndex3) * o.weight3; }
                            v[k] = WebSpace.Flip(Moved(v[k], false)); n[k] = WebSpace.Flip(Moved(n[k], true)).normalized;
                        }
                        parts.Add(Gather(v, n, lid.mesh.uv, lid.mesh.colors, null, new[] { lid.mesh.triangles.ToList() }, new[] { raw }));
                    }
                    foreach (var r in rigid)
                    {
                        if (r.piece != piece || !r.full.isReadable) continue;
                        var m = space.at.worldToLocalMatrix * r.view.transform.localToWorldMatrix; var v = r.full.vertices.Select(p => WebSpace.Flip(m.MultiplyPoint3x4(p))).ToArray(); var n = r.full.normals.Select(p => WebSpace.Flip(m.MultiplyVector(p).normalized)).ToList();
                        // A part that is mirrored by its scale would show its inside.
                        var t = Enumerable.Range(0, r.full.subMeshCount).Select(k => { var l = r.full.GetTriangles(k); if (m.determinant < 0f) for (int x = 0; x + 2 < l.Length; x += 3) (l[x], l[x + 1]) = (l[x + 1], l[x]); return l.ToList(); }).ToArray();
                        parts.Add(Gather(v, n, r.full.uv, r.full.colors, r.own ? Marks(r.own) : null, t, r.view.sharedMaterials.Select(Look).ToArray()));
                    }
                    if (parts.Count > 0) fragments.Add(Build(space, piece, cut.at, parts));
                }
            }
        }

        static List<Vector4> Marks(Mesh m) { var l = new List<Vector4>(); m.GetUVs(3, l); return l; }

        static (List<Vector3> v, List<Vector3> n, List<Vector2> uv, List<Color> c, List<Vector4> mark, List<int>[] t, Material[] looks) Gather(Vector3[] p, IReadOnlyList<Vector3> normal, Vector2[] uv, Color[] colors, List<Vector4> marks, List<int>[] lists, Material[] looks)
        {
            var slot = new Dictionary<int, int>(); var v = new List<Vector3>(); var n = new List<Vector3>(); var u = new List<Vector2>(); var c = new List<Color>(); var k = new List<Vector4>();
            var t = lists.Select(list => list.ConvertAll(i =>
            {
                if (slot.TryGetValue(i, out int s)) return s;
                slot[i] = s = v.Count; v.Add(p[i]); n.Add(i < normal.Count ? normal[i] : Vector3.up); u.Add(i < uv.Length ? uv[i] : new Vector2(.5f, .5f)); if (colors.Length > 0) c.Add(colors[i]); if (marks is { Count: > 0 }) k.Add(marks[i]); return s;
            })).ToArray();
            return (v, n, u, c, k, t, looks);
        }

        Fragment Build(WebSpace space, Piece piece, float at, List<(List<Vector3> v, List<Vector3> n, List<Vector2> uv, List<Color> c, List<Vector4> mark, List<int>[] t, Material[] looks)> parts)
        {
            var box = new Bounds(parts[0].v[0], Vector3.zero); foreach (var p in parts) foreach (var v in p.v) box.Encapsulate(v);
            var body = new GameObject("Teil " + piece).transform; body.SetParent(space.at, false); things.Add(body.gameObject); body.gameObject.SetActive(false);
            var f = new Fragment { piece = piece, at = at, body = body, from = box.center }; WebSpace.Put(body, box.center);
            foreach (var p in parts)
            {
                for (int i = 0, step = Mathf.Max(1, p.v.Count / 160); i < p.v.Count; i += step) f.points.Add(p.v[i] - box.center);
                var mesh = Own(new Mesh { name = body.name, subMeshCount = p.t.Length }); if (p.v.Count > 65000) mesh.indexFormat = IndexFormat.UInt32;
                mesh.SetVertices(p.v.ConvertAll(v => WebSpace.Flip(v - box.center))); mesh.SetNormals(p.n.ConvertAll(WebSpace.Flip)); mesh.SetUVs(0, p.uv); if (p.c.Count > 0) mesh.SetColors(p.c); if (p.mark.Count > 0) mesh.SetUVs(3, p.mark);
                mesh.subMeshCount = p.t.Length; for (int s = 0; s < p.t.Length; s++) mesh.SetTriangles(p.t[s], s); mesh.RecalculateBounds();
                var part = new GameObject("Stück") { layer = body.gameObject.layer }; part.transform.SetParent(body, false); part.AddComponent<MeshFilter>().sharedMesh = mesh; part.AddComponent<MeshRenderer>().sharedMaterials = p.looks;
            }
            (f.along, f.reach) = Axis(f.points, box.size); return f;
        }

        /// <summary>Direction in which a cloud of points is longest (power iteration on its spread) and how far it reaches.</summary>
        static (Vector3, float) Axis(List<Vector3> points, Vector3 size)
        {
            float xx = 0f, yy = 0f, zz = 0f, xy = 0f, xz = 0f, yz = 0f; foreach (var p in points) { xx += p.x * p.x; yy += p.y * p.y; zz += p.z * p.z; xy += p.x * p.y; xz += p.x * p.z; yz += p.y * p.z; }
            var along = size.normalized;
            for (int i = 0; i < 24; i++) { var next = new Vector3(xx * along.x + xy * along.y + xz * along.z, xy * along.x + yy * along.y + yz * along.z, xz * along.x + yz * along.y + zz * along.z); if (next.sqrMagnitude < 1e-9f) break; along = next.normalized; }
            return (along, points.Max(p => Mathf.Abs(Vector3.Dot(p, along))));
        }

        /// <summary>The figure as it is at `t`: what is off is gone from it, its cuts are open, the parts are out.</summary>
        public void Set(float t)
        {
            int n = 0; while (n < cuts.Length && t >= cuts[n].at) n++;
            if (!worn) { worn = true; foreach (var s in sources) if (s.skin) s.skin.sharedMesh = s.own; foreach (var r in rigid) if (r.own && r.filter) r.filter.sharedMesh = r.own; }
            if (n == state) return;
            state = n; var off = new bool[Count]; for (int i = 0; i < n; i++) foreach (var p in cuts[i].pieces) off[(int)p] = true;
            foreach (var s in sources)
            {
                if (!s.skin) continue;
                bool any = false; for (int k = 0; k < s.tris.Length; k++) { var rest = new List<int>(); for (int q = 0; q < Count; q++) if (!off[q]) rest.AddRange(s.tris[k][q]); s.own.SetTriangles(rest, k, false); any |= rest.Count > 0; }
                s.skin.forceRenderingOff = !any;
            }
            foreach (var r in rigid) if (r.view) r.view.forceRenderingOff = off[(int)r.piece];
            foreach (var l in lids) if (l.skin) l.skin.gameObject.SetActive(!off[(int)l.own] && off[(int)l.other]);
            foreach (var f in fragments) if (f.body) f.body.gameObject.SetActive(t >= f.at);
        }

        /// <summary>Gives the figure back whole.</summary>
        public void Dispose()
        {
            foreach (var s in sources) if (s.skin) { s.skin.sharedMesh = s.full; s.skin.forceRenderingOff = false; }
            foreach (var r in rigid) if (r.view) { r.view.forceRenderingOff = false; if (r.filter) r.filter.sharedMesh = r.full; }
            foreach (var t in things) if (t) { t.SetActive(false); Object.Destroy(t); }
            foreach (var m in made) if (m) Object.Destroy(m);
            fragments.Clear(); lids.Clear(); things.Clear(); made.Clear(); sources.Clear(); rigid.Clear(); waiting.Clear();
        }

        // ---- on their way -------------------------------------------------------------------------------

        /// <summary>A piece thrown at its moment: it flies, bounces once, tips over onto its long side and stays.</summary>
        public sealed class Throw
        {
            const float G = 9.81f, Slide = .42f;
            readonly Fragment f; readonly Vector3 v, axis, land; readonly float spin, t1, t2, up, high, rest; readonly Quaternion q1, q2;
            /// <summary>When it first touches the ground.</summary>
            public float Landed => f.at + t1;

            public Throw(Fragment piece, Vector3 v, Vector3 axis, float spin)
            {
                f = piece; this.v = v; this.axis = axis.normalized; this.spin = spin; high = f.reach * .5f; q1 = Quaternion.identity;
                for (int i = 0; i < 4; i++) { float drop = Mathf.Max(.001f, f.from.y - high); t1 = (v.y + Mathf.Sqrt(Mathf.Max(0f, v.y * v.y + 2f * G * drop))) / G; q1 = WebSpace.About(spin * t1, this.axis); high = f.Low(q1); }
                land = f.from + v * t1; land.y = high;
                var along = q1 * f.along; var flat = new Vector3(along.x, 0f, along.z); if (flat.sqrMagnitude < 1e-4f) flat = new Vector3(.3f, 0f, 1f);
                q2 = Quaternion.FromToRotation(along, flat.normalized) * q1; rest = f.Low(q2); up = Mathf.Min(2.2f, Mathf.Abs(v.y - G * t1) * .3f); t2 = (up + Mathf.Sqrt(up * up + 2f * G * Mathf.Max(0f, high - rest))) / G;
            }

            /// <summary>Where the piece is `t` seconds after its moment.</summary>
            public Vector3 At(float t)
            {
                if (t < t1) return f.from + v * t + Vector3.down * (G / 2f * t * t);
                float k = Mathf.Min(t - t1, t2); var p = land + v * (Slide * k); p.y = k >= t2 ? rest : high + up * k - G / 2f * k * k; return p;
            }
            public void Set(float t)
            {
                float u = Mathf.Max(0f, t - f.at); f.Put(At(u), u < t1 ? WebSpace.About(spin * u, axis) : Quaternion.Slerp(q1, q2, Mathf.SmoothStep(0f, 1f, (u - t1) / Mathf.Max(.08f, t2))));
            }
        }
    }
}

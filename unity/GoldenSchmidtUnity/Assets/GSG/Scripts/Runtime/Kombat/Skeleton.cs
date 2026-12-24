using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The bones inside a figure, for either shared skeleton (the web view's skeletonBody.ts): built once in the rest shape
    /// of its skin from the joints, each bone then hangs on the joint it belongs to and follows every clip. <see cref="Fall"/>
    /// lets go of them: they drop, turn over and lie in a heap, the skull comes last and rests on top. Drawn without objects
    /// of its own, only in the frames that ask for it.
    /// </summary>
    public sealed class Skeleton
    {
        static readonly string[] Hips = { "Hips", "pelvis" }, Spine = { "Spine", "spine_01" }, Chest = { "Chest", "spine_02" }, Upper = { "UpperChest", "spine_03" }, Neck = { "Neck", "neck_01" }, Head = { "Head" };
        static string[] Arm(char s) => new[] { "UpperArm" + s, "upperarm_" + char.ToLowerInvariant(s) };
        static string[] Fore(char s) => new[] { "LowerArm" + s, "lowerarm_" + char.ToLowerInvariant(s) };
        static string[] Hand(char s) => new[] { "Hand" + s, "hand_" + char.ToLowerInvariant(s) };
        static string[] Fingers(char s) => new[] { "Fingers" + s, "middle_01_" + char.ToLowerInvariant(s) };
        static string[] Thigh(char s) => new[] { "UpperLeg" + s, "thigh_" + char.ToLowerInvariant(s) };
        static string[] Shin(char s) => new[] { "LowerLeg" + s, "calf_" + char.ToLowerInvariant(s) };
        static string[] Foot(char s) => new[] { "Foot" + s, "foot_" + char.ToLowerInvariant(s) };
        static string[] Toes(char s) => new[] { "Toes" + s, "ball_" + char.ToLowerInvariant(s) };

        sealed class Piece
        {
            public Mesh mesh; public int bone; public Vector3 middle, spin, drift; public float lies, delay, turn;
            public Vector3 at, size; public Quaternion facing;
        }

        /// <summary>Collects painted shapes into one mesh.</summary>
        sealed class Shape
        {
            readonly List<Vector3> at = new(), normals = new(); readonly List<Color> tint = new(); readonly List<int> faces = new(); readonly float cm;
            public Shape(float cm) => this.cm = cm;
            public void Add(Mesh m, Matrix4x4 to, Color? paint = null)
            {
                int first = at.Count; var turned = to.inverse.transpose; var v = m.vertices; var n = m.normals;
                for (int i = 0; i < v.Length; i++)
                {
                    var p = to.MultiplyPoint3x4(v[i]); at.Add(p); normals.Add(turned.MultiplyVector(n[i]).normalized);
                    // Soot sits where the noise says.
                    float soot = .5f + .5f * Mathf.Sin(p.x / cm * .31f + 2f * Mathf.Sin(p.y / cm * .23f) + 1.3f * Mathf.Sin(p.z / cm * .41f));
                    tint.Add((paint ?? Color.Lerp(White, Burnt, .62f * soot * soot * soot)).linear);
                }
                foreach (int i in m.triangles) faces.Add(first + i);
            }
            public Mesh Done()
            {
                var m = new Mesh { name = "Knochen" };
                m.SetVertices(at); m.SetNormals(normals); m.SetColors(tint); m.SetTriangles(faces, 0); m.RecalculateBounds(); NeutralUv(m); return m;
            }
        }

        static readonly Color White = Palette.Hex("#eadfc6"), Burnt = Palette.Hex("#4b3d30"), Dark = Palette.Hex("#0d0a08"), Tooth = Palette.Hex("#fff8e4");
        static Mesh ball, block, rod; static Material plain, bright;

        public readonly Figure of;
        readonly Transform[] bones; readonly Matrix4x4[] binds; readonly List<Piece> pieces = new();
        readonly Piece chest, skull, jaw; readonly Vector3 hinge; readonly float cm, heap;
        float open;

        /// <summary>The skeleton of the model this figure shows now; `last` is kept while that is still the same.</summary>
        public static Skeleton For(Figure figure, Skeleton last)
        {
            if (last != null && last.of == figure && last.bones.Length > 0 && last.bones[0]) return last;
            last?.Dispose();
            var skin = figure.GetComponentsInChildren<SkinnedMeshRenderer>(true).Where(r => r.sharedMesh).OrderByDescending(r => r.bones.Length).FirstOrDefault();
            return skin == null || skin.sharedMesh.bindposes.Length != skin.bones.Length ? null : new Skeleton(figure, skin);
        }

        Skeleton(Figure figure, SkinnedMeshRenderer skin)
        {
            of = figure; bones = skin.bones;
            ball ??= Plates.Ball(Vector3.one, default, 12, 8); block ??= Cube(); rod ??= Plates.Tube(1f, 1f, 1f, new Vector3(0f, -.5f, 0f), 8, 1);
            if (!plain)
            {
                plain = new Material(Toon(Color.white, 0f, .15f)) { name = "Knochen" }; plain.SetFloat("_VertexColor", 1f);
                bright = new Material(Toon(Palette.Hex("#fff0c8"), 0f, .3f, Palette.Hex("#ffd98a") * 1.5f)) { name = "Knochen im Licht" };
            }
            // Some models are drawn lying on their back (z up); here +y is up and +z ahead.
            var rest = skin.sharedMesh.bindposes; var names = bones.Select(b => b ? b.name : "").ToArray();
            int Index(string[] of) { foreach (var n in of) { int i = Array.IndexOf(names, n); if (i >= 0) return i; } return -1; }
            var up = Matrix4x4.identity; int h0 = Index(Hips), h1 = Index(Head);
            if (h0 >= 0 && h1 >= 0) { var d = (Vector3)rest[h1].inverse.GetColumn(3) - (Vector3)rest[h0].inverse.GetColumn(3); if (d.z > Mathf.Abs(d.y)) up = Matrix4x4.Rotate(Quaternion.AngleAxis(-90f, Vector3.right)); }
            var lying = up.inverse; binds = rest.Select(m => m * lying).ToArray();
            Vector3? Joint(string[] of) { int i = Index(of); return i < 0 ? null : (Vector3)binds[i].inverse.GetColumn(3); }
            Vector3 Must(string[] of) => Joint(of) ?? Vector3.zero;
            Vector3 hips = Must(Hips), neck = Must(Neck), head = Must(Head), upper = Joint(Upper) ?? Must(Chest), armL = Must(Arm('L')), armR = Must(Arm('R')), ankle = Must(Foot('L'));
            float c1 = cm = Mathf.Max(1e-5f, (neck.y - ankle.y) / 130f); float wide = Mathf.Abs(armL.x - armR.x); var dice = Plates.Dice(5);

            // ---- the shapes
            Shape s = null;
            void Ball(float x, float y, float z, float sx, float sy, float sz, Color? paint = null) => s.Add(ball, Matrix4x4.TRS(new Vector3(x, y, z), Quaternion.identity, new Vector3(sx, sy, sz)), paint);
            void Box(float x, float y, float z, float sx, float sy, float sz, Color? paint = null) => s.Add(block, Matrix4x4.TRS(new Vector3(x, y, z), Quaternion.identity, new Vector3(sx, sy, sz)), paint);
            // A long bone: slim shaft, two knuckles at either end.
            void Long(Vector3 a, Vector3 b, float r, float knob = 1.5f)
            {
                var way = b - a; if (way.sqrMagnitude < 1e-12f) return;
                var to = Matrix4x4.TRS((a + b) / 2f, Quaternion.FromToRotation(Vector3.up, way), Vector3.one); float h = way.magnitude * .94f;
                s.Add(Shaft(), to * Matrix4x4.Scale(new Vector3(r, h, r)));
                foreach (float y in new[] { -.47f, .47f }) foreach (float x in new[] { -.62f, .62f }) s.Add(ball, to * Matrix4x4.TRS(new Vector3(x * r * knob * .8f, y * h, 0f), Quaternion.identity, Vector3.one * (r * knob * .72f)));
            }
            Piece Add(string[] on, float delay = 0f, float lies = 2.2f)
            {
                var m = s.Done(); var p = new Piece
                {
                    mesh = m, bone = Mathf.Max(0, Index(on)), middle = m.bounds.center, lies = lies, delay = delay, spin = new Vector3(dice() - .5f, dice() - .5f, dice() - .5f).normalized,
                    drift = new Vector3((dice() - .5f) * .55f, .1f + .3f * dice(), (dice() - .5f) * .75f), turn = 1.2f + 1.6f * dice()
                };
                pieces.Add(p); s = new Shape(c1); return p;
            }
            s = new Shape(c1);

            foreach (char side in "LR")
            {
                Vector3 arm = Must(Arm(side)), fore = Must(Fore(side)), hand = Must(Hand(side)); float outside = Mathf.Sign(arm.x - neck.x); var fingers = Joint(Fingers(side)) ?? hand + new Vector3(outside * 8f * cm, 0f, 0f);
                Long(arm, fore, 1.55f * cm); Add(Arm(side), .05f);
                var across = Vector3.Cross(fore - hand, Vector3.up).normalized * (1.1f * cm); if (across.sqrMagnitude < 1e-12f) across = new Vector3(0f, 0f, 1.1f * cm);
                Long(fore + across, hand + across, 1f * cm, 1.3f); Long(fore - across, hand - across, .8f * cm, 1.3f); Add(Fore(side), .02f);
                var along = (fingers - hand).normalized; var beside = Vector3.Cross(along, Vector3.up).normalized; if (beside.sqrMagnitude < .5f) beside = Vector3.forward;
                Ball(hand.x + along.x * cm, hand.y + along.y * cm, hand.z + along.z * cm, 1.8f * cm, 1.3f * cm, 1.8f * cm);
                for (int f = 0; f < 4; f++)
                {
                    float w = (f - 1.5f) * 1.5f * cm; Vector3 low = hand + along * (2f * cm) + beside * (w * .7f), mid = hand + along * (9f * cm) + beside * (w * 1.1f), tip = hand + along * ((15.5f - Mathf.Abs(f - 1.4f)) * cm) + beside * (w * 1.25f);
                    Long(low, mid, .5f * cm, 1.2f); Long(mid, tip, .42f * cm, 1.2f);
                }
                // The thumb lies on the front of the hand.
                float ahead = Mathf.Sign(beside.z == 0f ? 1f : beside.z); Long(hand + beside * (ahead * 1.4f * cm), hand + along * (6f * cm) + beside * (ahead * 5f * cm), .55f * cm, 1.2f); Add(Hand(side), 0f, 1.2f);
                Vector3 thigh = Must(Thigh(side)), shin = Must(Shin(side)), foot = Must(Foot(side)), toes = Joint(Toes(side)) ?? foot + new Vector3(0f, -6f * cm, 12f * cm);
                Long(thigh, shin, 2f * cm); Add(Thigh(side), .10f);
                Long(shin, foot, 1.45f * cm); Long(shin + new Vector3(outside * 2.3f * cm, -2f * cm, -cm), foot + new Vector3(outside * 2f * cm, 1.5f * cm, -cm), .7f * cm, 1.2f); Ball(shin.x, shin.y, shin.z + 2.6f * cm, 1.8f * cm, 2f * cm, cm); Add(Shin(side), .14f);
                float sole = toes.y - .4f * cm; Ball(foot.x, sole + 2.2f * cm, foot.z - 3f * cm, 2.1f * cm, 2.1f * cm, 3f * cm); Ball(foot.x, (foot.y + sole) / 2f + cm, foot.z + 1.5f * cm, 2.1f * cm, 2f * cm, 2.6f * cm);
                for (int f = 0; f < 5; f++) { float x = foot.x + outside * (f - 2) * 1.5f * cm; Long(new Vector3(foot.x + (x - foot.x) * .6f, sole + 3f * cm, foot.z + 3f * cm), new Vector3(x, sole + .8f * cm, toes.z + (4f - .8f * f) * cm), .62f * cm, 1.2f); }
                Add(Foot(side), .18f, 1.6f);
            }

            // Pelvis: two blades, the rim of the bowl and the sacrum.
            float bowl = Mathf.Max(9f * cm, Mathf.Abs(Must(Thigh('L')).x - hips.x) * 1.05f + 2.5f * cm);
            s.Add(Torus(1f, .19f, 20, 7), Matrix4x4.TRS(new Vector3(hips.x, hips.y - 1.5f * cm, hips.z), Quaternion.identity, new Vector3(bowl * .78f, 5f * cm, bowl * .56f)) * Matrix4x4.Rotate(Quaternion.AngleAxis(-20f, Vector3.right)));
            foreach (int x in new[] { -1, 1 }) s.Add(ball, Matrix4x4.TRS(new Vector3(hips.x + x * bowl * .72f, hips.y + 3.4f * cm, hips.z - .5f * cm), Quaternion.AngleAxis(-x * 31f, Vector3.forward), new Vector3(1.4f * cm, 6f * cm, 6f * cm)));
            Ball(hips.x, hips.y + .5f * cm, hips.z - bowl * .5f, 3f * cm, 5f * cm, 1.7f * cm); Add(Hips, .12f, 5f);

            // Spine: vertebrae from the pelvis to the skull, each on the joint below it. Ribs, collar bones and shoulder blades on the upper chest.
            var line = new[] { hips + new Vector3(0f, 3f * cm, -bowl * .42f), new Vector3(hips.x, Mathf.Lerp(hips.y, upper.y, .55f), Mathf.Lerp(hips.z, upper.z, .55f) - 5f * cm), new Vector3(neck.x, neck.y - 2f * cm, neck.z - 4f * cm), new Vector3(head.x, head.y + cm, head.z - .5f * cm) };
            var owners = new[] { Spine, Chest, Upper, Neck }.Where(n => Index(n) >= 0).ToArray(); int chestAt = Mathf.Max(0, Array.FindIndex(owners, n => n == (Index(Upper) >= 0 ? Upper : Chest))); const int rows = 17;
            float top = neck.y - 5f * cm, bottom = Mathf.Max(Mathf.Lerp(hips.y, neck.y, .38f), top - 26f * cm), half = Mathf.Min(wide * .43f, 17f * cm), front = neck.z + half * .55f, back = neck.z - half * .62f;
            for (int k = 0; k < owners.Length; k++)
            {
                for (int i = 0; i < rows; i++)
                {
                    var p = Along(line, (i + .5f) / rows); int owner = 0; for (int o = 0; o < owners.Length; o++) if (Must(owners[o]).y <= p.y + cm) owner = o;
                    if (owner != k) continue;
                    float r = Mathf.Lerp(2.5f, 1.7f, i / (float)rows) * cm; s.Add(rod, Matrix4x4.TRS(p, Quaternion.identity, new Vector3(r * .95f, 2.3f * cm, r * .95f)));
                    Ball(p.x, p.y - .4f * cm, p.z - r * 1.35f, .55f * cm, .8f * cm, 1.5f * cm); foreach (int x in new[] { -1, 1 }) Ball(p.x + x * r * 1.25f, p.y, p.z - r * .4f, 1.1f * cm, .5f * cm, .6f * cm);
                }
                if (k == chestAt)
                {
                    for (int i = 0; i < 7; i++)
                    {
                        float u = i / 6f, y = Mathf.Lerp(top, bottom, u), w = half * (.62f + .42f * Mathf.Sin(Mathf.Min(1f, u * 1.25f + .12f) * Mathf.PI * .62f)), gap = i > 4 ? .62f + .16f * (i - 4) : .12f;
                        foreach (int x in new[] { -1, 1 })
                            s.Add(Hose(Enumerable.Range(0, 15).Select(n => { float q = n * 9f / 14f, a = Mathf.PI * (q / 9f) * (1f - gap * .32f); return new Vector3(neck.x + x * (Mathf.Sin(a) * w + .6f * c1), y - (1f - Mathf.Cos(a)) * 2.4f * c1 + (q > 6f ? (q - 6f) * .8f * c1 : 0f), (front + back) / 2f - Mathf.Cos(a) * (front - back) / 2f); }).ToArray(), .78f * cm), Matrix4x4.identity);
                    }
                    Box(neck.x, Mathf.Lerp(top, bottom, .32f) - 1.5f * cm, front + .2f * cm, 2.8f * cm, (top - bottom) * .68f, 1.3f * cm);
                    foreach (var arm in new[] { armL, armR })
                    {
                        float x = Mathf.Sign(arm.x - neck.x); Long(new Vector3(neck.x + x * 1.6f * cm, top + 1.2f * cm, front), new Vector3(arm.x - x * 1.5f * cm, arm.y + 2f * cm, arm.z), .85f * cm, 1.3f);
                        s.Add(ball, Matrix4x4.TRS(new Vector3(neck.x + x * half * .72f, top - 6f * cm, back - .6f * cm), Quaternion.AngleAxis(x * 20f, Vector3.up), new Vector3(4.6f * cm, 6.5f * cm, .8f * cm)));
                    }
                }
                var piece = Add(owners[k], .08f + .02f * k, k == chestAt ? half * .75f / cm : 2.6f); if (k == chestAt) chest = piece;
            }

            // Skull: brain case, brow, cheeks, upper teeth; black hollows; the jaw is a piece of its own.
            var size = SkullSize(skin, Array.IndexOf(names, "Head"), up, head, cm); float sx = size.x, sy = size.y, sz = size.z; var c = new Vector3(head.x, head.y + sy * .98f, head.z + sz * .10f); float face = c.z + sz * .80f;
            Ball(c.x, c.y + sy * .18f, c.z - sz * .06f, sx, sy * .82f, sz); Ball(c.x, c.y - sy * .30f, c.z + sz * .42f, sx * .72f, sy * .50f, sz * .50f);
            foreach (int x in new[] { -1, 1 }) { Ball(c.x + x * sx * .56f, c.y - sy * .28f, c.z + sz * .56f, sx * .26f, sy * .15f, sz * .30f); Ball(c.x + x * sx * .37f, c.y + sy * .20f, face - sz * .02f, sx * .34f, sy * .10f, sz * .16f); Ball(c.x + x * sx * .37f, c.y - sy * .04f, face + sz * .02f, sx * .265f, sy * .225f, sz * .17f, Dark); }
            Ball(c.x, c.y - sy * .37f, face + sz * .10f, sx * .10f, sy * .13f, sz * .08f, Dark);
            for (int i = 0; i < 6; i++) Box(c.x + (i - 2.5f) * sx * .155f, c.y - sy * .70f, face + sz * (.06f - .02f * Mathf.Abs(i - 2.5f)), sx * .135f, sy * .17f, sz * .10f, Tooth);
            skull = Add(Head, .22f, sy / cm * .72f);
            Ball(c.x, c.y - sy * .98f, c.z + sz * .62f, sx * .52f, sy * .15f, sz * .34f); foreach (int x in new[] { -1, 1 }) Long(new Vector3(c.x + x * sx * .50f, c.y - sy * .95f, c.z + sz * .48f), new Vector3(c.x + x * sx * .62f, c.y - sy * .38f, c.z + sz * .02f), sx * .12f, .8f);
            for (int i = 0; i < 6; i++) Box(c.x + (i - 2.5f) * sx * .135f, c.y - sy * .85f, face + sz * (.03f - .02f * Mathf.Abs(i - 2.5f)), sx * .115f, sy * .13f, sz * .09f, Tooth);
            jaw = Add(Head, .16f, 1.6f); hinge = new Vector3(c.x, c.y - sy * .38f, c.z); heap = half / cm * 1.5f; chest ??= pieces[0];
        }

        static Mesh shaft;
        static Mesh Shaft() => shaft ? shaft : shaft = Plates.Placed(Lathe(new[] { new Vector2(0f, -.5f), new Vector2(.9f, -.5f), new Vector2(1.15f, -.42f), new Vector2(.72f, -.3f), new Vector2(.6f, 0f), new Vector2(.72f, .3f), new Vector2(1.15f, .42f), new Vector2(.9f, .5f), new Vector2(0f, .5f) }, 9), Matrix4x4.identity);
        static Mesh Cube() { var half = Plates.Outline(-.5f, -.5f, .5f, -.5f, .5f, .5f, -.5f, .5f); return Plates.Slab(half, 1f, 0f, true); }
        /// <summary>A round tube along points.</summary>
        static Mesh Hose(Vector3[] way, float r, int sides = 6)
        {
            var v = new List<Vector3>(); var t = new List<int>();
            for (int i = 0; i < way.Length; i++)
            {
                var d = (way[Mathf.Min(i + 1, way.Length - 1)] - way[Mathf.Max(0, i - 1)]).normalized; var x = Vector3.Cross(Vector3.up, d).normalized; var y = Vector3.Cross(d, x);
                for (int k = 0; k < sides; k++) { float a = k * Mathf.PI * 2f / sides; v.Add(way[i] + (x * Mathf.Cos(a) + y * Mathf.Sin(a)) * r); }
                if (i > 0) for (int k = 0; k < sides; k++) { int a = (i - 1) * sides + k, b = (i - 1) * sides + (k + 1) % sides; t.AddRange(new[] { a, b, a + sides, b, b + sides, a + sides }); }
            }
            var m = new Mesh { name = "Rippe" }; m.SetVertices(v); m.SetTriangles(t, 0); m.RecalculateNormals(); return m;
        }
        static Vector3 Along(Vector3[] p, float u)
        {
            float f = u * (p.Length - 1); int i = Mathf.Min((int)f, p.Length - 2); float t = f - i; Vector3 b = p[i], c = p[i + 1], a = i > 0 ? p[i - 1] : 2f * b - c, d = i + 2 < p.Length ? p[i + 2] : 2f * c - b;
            return .5f * (2f * b + (c - a) * t + (2f * a - 5f * b + 4f * c - d) * t * t + (3f * b - a - 3f * c + d) * t * t * t);
        }
        /// <summary>Half axes of the skull from the skin that hangs on the head, without letting hair, horns or a beard blow it up.</summary>
        static Vector3 SkullSize(SkinnedMeshRenderer skin, int bone, Matrix4x4 up, Vector3 head, float cm)
        {
            var wide = new List<float>(); var high = new List<float>();
            if (bone >= 0 && skin.sharedMesh.isReadable)
            {
                var v = skin.sharedMesh.vertices; var w = skin.sharedMesh.boneWeights;
                for (int i = 0; i < w.Length; i += 2)
                {
                    float share = (w[i].boneIndex0 == bone ? w[i].weight0 : 0f) + (w[i].boneIndex1 == bone ? w[i].weight1 : 0f) + (w[i].boneIndex2 == bone ? w[i].weight2 : 0f) + (w[i].boneIndex3 == bone ? w[i].weight3 : 0f);
                    if (share < .7f) continue;
                    var p = up.MultiplyPoint3x4(v[i]); wide.Add(Mathf.Abs(p.x - head.x)); high.Add(p.y - head.y);
                }
            }
            static float Part(List<float> list, float share, float other) { if (list.Count == 0) return other; list.Sort(); return list[(int)(share * (list.Count - 1))]; }
            float x = Mathf.Clamp(Part(wide, .88f, 7.5f * cm) * .92f, 6.4f * cm, 10.5f * cm), y = Mathf.Clamp(Part(high, .9f, 20f * cm) * .5f, 9f * cm, 13f * cm);
            return new Vector3(x, y, x * 1.14f);
        }

        // ---- in the scene -------------------------------------------------------------------------------

        Matrix4x4 On(Piece p)
        {
            var m = bones[p.bone].localToWorldMatrix * binds[p.bone];
            return p == jaw && open != 0f ? m * Matrix4x4.Translate(hinge) * Matrix4x4.Rotate(Quaternion.AngleAxis(open * Mathf.Rad2Deg, Vector3.right)) * Matrix4x4.Translate(-hinge) : m;
        }
        static void Show(Piece p, Matrix4x4 at, bool lit, float behind)
        {
            if (behind != 0f) at = Matrix4x4.Translate(Vector3.forward * behind) * at;
            Graphics.RenderMesh(new RenderParams(lit ? bright : plain) { shadowCastingMode = lit ? UnityEngine.Rendering.ShadowCastingMode.Off : UnityEngine.Rendering.ShadowCastingMode.On, receiveShadows = !lit }, p.mesh, 0, at);
        }
        /// <summary>How far the jaw hangs open (rad).</summary>
        public void Jaw(float by) => open = by;
        /// <summary>The bones in the figure's pose of this frame; `behind`: that far back (m), so that none shows through skin that is still there.</summary>
        public void Follow(bool lit, float behind = 0f) { foreach (var p in pieces) Show(p, On(p), lit, behind); }
        /// <summary>Remembers the pose of this frame: from here the bones fall.</summary>
        public void Release() { foreach (var p in pieces) { var m = On(p); p.at = m.MultiplyPoint3x4(p.middle); p.facing = m.rotation; p.size = m.lossyScale; } }
        /// <summary>`t` seconds after the bones let go.</summary>
        public void Fall(float t)
        {
            const float g = 9.81f, hop = .16f; var gaze = Quaternion.Euler(-7f, 180f, 9f); float middle = chest.at.x;
            foreach (var p in pieces)
            {
                bool top = p == skull; float k = Mathf.Max(0f, t - p.delay), unit = p.size.x * cm, rest = Mathf.Min(p.at.y, p.lies * unit + (top ? heap * unit : 0f)), v = p.drift.y;
                // Down in free fall, one small hop, then still.
                float land = (v + Mathf.Sqrt(v * v + 2f * g * Mathf.Max(0f, p.at.y - rest))) / g, u = Mathf.Min(1f, k / land), high = k < land ? p.at.y + v * k - g / 2f * k * k : rest + (k < land + hop ? .035f * Mathf.Sin((k - land) / hop * Mathf.PI) : 0f), on = Mathf.Min(1f, k / (land + hop)), over = 1f - (1f - u) * (1f - u);
                var at = top ? new Vector3(Mathf.Lerp(p.at.x, chest.at.x + chest.drift.z * .5f, on), high, Mathf.Lerp(p.at.z, chest.at.z * .65f + chest.drift.x * .5f - 7f * unit, on))
                    : new Vector3(p.at.x + (middle - p.at.x) * .15f * on + p.drift.z * on * land, high, p.at.z * (1f - .35f * on) + p.drift.x * on * land);
                var turned = top ? Quaternion.Slerp(p.facing, gaze, over) : Quaternion.AngleAxis(p.turn * over * Mathf.Rad2Deg, p.spin) * p.facing;
                Show(p, Matrix4x4.TRS(at, turned, p.size) * Matrix4x4.Translate(-p.middle), false, 0f);
            }
        }
        public void Dispose() { foreach (var p in pieces) UnityEngine.Object.Destroy(p.mesh); pieces.Clear(); }
    }
}

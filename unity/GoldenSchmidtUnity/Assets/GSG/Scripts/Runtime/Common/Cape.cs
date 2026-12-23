using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace GSG
{
    /// <summary>
    /// The cape of a forge figure on bone chains ("Cape&lt;column&gt;&lt;row&gt;" under the upper back): every chain swings
    /// with the body, keeps its width and stays behind trunk and legs. The same simulation as the app's
    /// src/three/clothChains.ts. Reduced motion, a jump and the first picture show the shape in which it comes to rest.
    /// <see cref="Setup"/> runs once on the template in its rest pose; Unity copies the measured values with the figure.
    /// </summary>
    [Serializable]
    public sealed class Cape
    {
        const float Step = 1f / 120f, Gravity = 9.81f;
        /// <summary>Body parts the cape slides over: from bone to bone, radius in metres.</summary>
        static readonly (string a, string b, float r)[] Body =
        {
            ("Hips", "UpperChest", .132f), ("UpperChest", "Neck", .120f), ("Head", "Head", .125f),
            ("UpperLegL", "LowerLegL", .098f), ("UpperLegR", "LowerLegR", .098f), ("LowerLegL", "FootL", .080f), ("LowerLegR", "FootR", .080f)
        };
        /// <summary>How strongly a joint keeps the sewn shape: held at the shoulders, free at the hem.</summary>
        static readonly float[] Hold = { .34f, .09f, .035f, .015f };

        [SerializeField] int rows;
        [SerializeField] Transform[] bones = { }, from = { }, to = { };
        [SerializeField] Quaternion[] rest = { };
        [SerializeField] Vector3[] tips = { };
        [SerializeField] float[] radii = { };
        [SerializeField] Transform chest, hips;
        /// <summary>"Behind" as seen by the upper back and by the hips.</summary>
        [SerializeField] Vector3 behindChest, behindHips;

        Vector3[] at, before, guide, a, b;
        Vector3 anchor, chestAt, hipsAt, chestBack, hipsBack, lastBack, up;
        float scale, floor;
        bool ready;

        public bool Worn => bones.Length > 0;

        public void Setup(Dictionary<string, Transform> nodes, Transform figure)
        {
            var all = new List<Transform>();
            for (int c = 0; nodes.ContainsKey($"Cape{c}0"); c++)
            {
                rows = 0;
                while (nodes.TryGetValue($"Cape{c}{rows}", out var bone)) { all.Add(bone); rows++; }
            }
            if (all.Count == 0 || !nodes.TryGetValue("Hips", out hips)) return;
            bones = all.ToArray();
            chest = bones[0].parent;
            rest = bones.Select(t => t.localRotation).ToArray();
            // Each joint points to the next one; the last one continues the line.
            tips = bones.Select((t, i) => i % rows + 1 < rows ? bones[i + 1].localPosition : Quaternion.Inverse(t.localRotation) * t.localPosition).ToArray();
            behindChest = Quaternion.Inverse(chest.rotation) * -figure.forward;
            behindHips = Quaternion.Inverse(hips.rotation) * -figure.forward;
            var parts = Body.Where(p => nodes.ContainsKey(p.a) && nodes.ContainsKey(p.b)).ToArray();
            from = parts.Select(p => nodes[p.a]).ToArray(); to = parts.Select(p => nodes[p.b]).ToArray(); radii = parts.Select(p => p.r).ToArray();
        }

        /// <summary>After the pose of the frame stands. `ground`: height of the floor under the figure.</summary>
        public void Tick(float dt, float ground)
        {
            if (!Worn || !chest || !hips) return;
            at ??= new Vector3[bones.Length]; before ??= new Vector3[bones.Length]; guide ??= new Vector3[bones.Length];
            a ??= new Vector3[from.Length]; b ??= new Vector3[from.Length];
            Read(ground);
            var here = bones[0].position;
            float moved = Vector3.Distance(here, anchor) + Vector3.Distance(chestBack, lastBack) * .2f * scale;
            if (!ready || Fx.Reduced || moved > .45f * scale) Settle();
            else if (dt > 0f)
            {
                float time = Mathf.Min(dt, .05f);
                int n = Mathf.Max(1, Mathf.CeilToInt(time / Step - 1e-4f));
                for (int i = 0; i < n; i++) Advance(time / n, .985f);
            }
            ready = true; anchor = here; lastBack = chestBack;
            Apply();
        }

        void Read(float ground)
        {
            scale = chest.lossyScale.x; floor = ground + .012f;
            for (int i = 0; i < from.Length; i++) { a[i] = from[i].position; b[i] = to[i].position; }
            chestAt = chest.position; hipsAt = hips.position;
            chestBack = chest.rotation * behindChest; hipsBack = hips.rotation * behindHips;
            up = (chestAt - hipsAt).normalized;
            for (int i = 0; i < bones.Length; i++) bones[i].localRotation = rest[i];
            for (int i = 0; i < bones.Length; i++) guide[i] = bones[i].TransformPoint(tips[i]);
        }

        void Advance(float h, float damping)
        {
            float fall = -Gravity * h * h * scale;
            for (int k = 0; k < at.Length; k++)
            {
                var old = at[k];
                var p = old + (old - before[k]) * damping + Vector3.up * fall;
                at[k] = Vector3.Lerp(p, guide[k], Hold[Mathf.Min(k % rows, Hold.Length - 1)] * h * 120f * .35f);
                before[k] = old;
            }
            for (int round = 0; round < 3; round++)
            {
                // Width between neighbouring chains: the cloth may bunch up a little, but not stretch.
                for (int k = 0; k + rows < at.Length; k++)
                {
                    float want = Vector3.Distance(guide[k], guide[k + rows]);
                    var way = at[k + rows] - at[k]; float d = Mathf.Max(way.magnitude, 1e-6f);
                    float off = d > want ? (d - want) / d : d < want * .8f ? (d - want * .8f) / d : 0f;
                    at[k] += way * (off * .5f); at[k + rows] -= way * (off * .5f);
                }
                for (int k = 0; k < at.Length; k++) at[k] = Keep(k, at[k]);
            }
        }

        Vector3 Keep(int k, Vector3 p)
        {
            int i = k % rows;
            // Never through the back to the front.
            Vector3 plane = i < 2 ? chestAt : hipsAt, dir = i < 2 ? chestBack : hipsBack;
            float depth = Vector3.Dot(p - plane, dir), least = (i < 2 ? .115f : .05f) * scale;
            if (depth < least) p += dir * (least - depth);
            // Flying up, the hem stays behind shoulders and head.
            if (i >= 2)
            {
                float high = Vector3.Dot(p - chestAt, up), behind = Vector3.Dot(p - chestAt, chestBack), k0 = Mathf.Clamp01((high + .30f * scale) / (.25f * scale));
                float need = .13f * scale * k0 * k0 * (3f - 2f * k0);
                if (behind < need) p += chestBack * (need - behind);
            }
            for (int c = 0; c < a.Length; c++)
            {
                var axis = b[c] - a[c]; float size = axis.sqrMagnitude;
                var way = p - (a[c] + axis * (size > 1e-9f ? Mathf.Clamp01(Vector3.Dot(p - a[c], axis) / size) : 0f));
                float d = way.magnitude, r = radii[c] * scale;
                if (d < r && d > 1e-6f) p += way * ((r - d) / d);
            }
            if (p.y < floor) p.y = floor;
            // Length to the joint above.
            var joint = i > 0 ? at[k - 1] : bones[k].position;
            var line = p - joint;
            return joint + line * (tips[k].magnitude * scale / Mathf.Max(line.magnitude, 1e-6f));
        }

        void Settle()
        {
            for (int k = 0; k < at.Length; k++) at[k] = before[k] = guide[k];
            for (int i = 0; i < 70; i++) Advance(Step * 1.6f, .86f);
            for (int k = 0; k < at.Length; k++) before[k] = at[k];
        }

        /// <summary>Turns every bone towards its simulated tip.</summary>
        void Apply()
        {
            for (int k = 0; k < bones.Length; k++)
            {
                var bone = bones[k];
                bone.localRotation = rest[k];
                bone.rotation = Quaternion.FromToRotation(bone.rotation * tips[k], at[k] - bone.position) * bone.rotation;
            }
        }
    }
}

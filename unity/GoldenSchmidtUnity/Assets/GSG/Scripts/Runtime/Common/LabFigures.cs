using System;
using System.Collections.Generic;
using System.Linq;
using GLTFast;
using GLTFast.Logging;
using GLTFast.Materials;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.Rendering;
using Material = UnityEngine.Material;
using Object = UnityEngine.Object;

namespace GSG
{
    /// <summary>
    /// Admin figures (hot Mili, docs/approved-character-design.md): not part of the build. The first figure that
    /// needs one loads the app's own file (public/models/lab/*.glb, next to the build on the same server) with
    /// glTFast, so every player keeps the small download and Unity always shows the app's current version.
    /// Materials become GSG/Toon (base map, alpha mask, two sides, vertex colours), clips stay in the file
    /// (legacy Animation, played by <see cref="Figure"/>), the first option of each look of the file is shown
    /// (Mili: dress, mandarin, brown hair) and <see cref="LabRig"/> adds the breast springs and the glute followers
    /// from the file's extras. Until the file is there (or if it fails) a base human stands in.
    /// </summary>
    public static class LabFigures
    {
        public class Spec
        {
            public string id, file;
            /// <summary>Morph weights (0…1) of a delivered face, as in the app (riggedFigure.ts RIGGED_SPECS).</summary>
            public (string shape, float weight)[] face = { };
        }

        public static readonly Spec[] Specs =
        {
            new Spec { id = "lab_mili", file = "lab/mili" },
            new Spec { id = "lab_mili_codex", file = "lab/mili_codex", face = new[] { ("Smile_L", 0.325f), ("Smile_R", 0.43f) } }
        };

        public static bool Known(string id) => Array.Exists(Specs, s => s.id == id);

        /// <summary>Standing height in Unity: the whole figure (hair included) as tall as the base humans.</summary>
        const float Height = 1.6f;

        class Entry { public GameObject template; public bool done; public readonly List<Action<GameObject>> waiting = new List<Action<GameObject>>(); }
        static readonly Dictionary<string, Entry> entries = new Dictionary<string, Entry>();
        static Transform shelf;

        /// <summary>A fresh cache on every start (the editor keeps statics between play sessions, the templates not).</summary>
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Reset() { entries.Clear(); shelf = null; }

        /// <summary>Starts loading early (the app's own figure, when a game opens).</summary>
        public static void Preload(string id) { if (Known(id)) Request(id, null); }

        /// <summary>Hands over the loaded figure (at once when loaded, else later; null if it cannot be loaded).</summary>
        public static void Request(string id, Action<GameObject> ready)
        {
            var spec = Array.Find(Specs, s => s.id == id);
            if (spec == null) { ready?.Invoke(null); return; }
            if (!entries.TryGetValue(id, out var entry))
            {
                entry = entries[id] = new Entry();
                Load(spec, entry);
            }
            if (entry.done) ready?.Invoke(entry.template);
            else if (ready != null) entry.waiting.Add(ready);
        }

        /// <summary>The figure's file next to the build: /unity/spiele/ → /models/…; in the editor the repository's public folder.</summary>
        static Uri UrlOf(Spec spec)
        {
            var page = Application.absoluteURL;
            if (!string.IsNullOrEmpty(page) && page.StartsWith("http")) return new Uri(new Uri(page), $"../../models/{spec.file}.glb");
#if UNITY_EDITOR
            return new Uri(System.IO.Path.GetFullPath(System.IO.Path.Combine(Application.dataPath, $"../../../public/models/{spec.file}.glb")));
#else
            return null;
#endif
        }

        static async void Load(Spec spec, Entry entry)
        {
            GameObject template = null;
            try { template = await Build(spec); }
            catch (Exception e) { Debug.LogWarning($"[GSG] {spec.id}: {e.Message}"); }
            entry.template = template;
            entry.done = true;
            foreach (var ready in entry.waiting) ready(template);
            entry.waiting.Clear();
        }

        static async System.Threading.Tasks.Task<GameObject> Build(Spec spec)
        {
            var url = UrlOf(spec) ?? throw new Exception("keine Adresse");
            byte[] bytes;
            using (var request = UnityWebRequest.Get(url))
            {
                var op = request.SendWebRequest();
                while (!op.isDone) await System.Threading.Tasks.Task.Yield();
                if (request.result != UnityWebRequest.Result.Success) throw new Exception($"{url}: {request.error}");
                bytes = request.downloadHandler.data;
            }
            var doc = Extras(bytes);

            if (!shelf)
            {
                // Out of sight while building; inactive once built (templates only, never drawn).
                shelf = new GameObject("Laborfiguren").transform;
                shelf.position = Vector3.down * 10000f;
                Object.DontDestroyOnLoad(shelf.gameObject);
            }
            shelf.gameObject.SetActive(true);
            var root = new GameObject(spec.id);
            root.transform.SetParent(shelf, false);
            try { await Assemble(spec, url, bytes, doc, root); return root; }
            catch { Object.Destroy(root); throw; }
            finally { shelf.gameObject.SetActive(false); }
        }

        static async System.Threading.Tasks.Task Assemble(Spec spec, Uri url, byte[] bytes, Doc doc, GameObject root)
        {
            var gltf = new GltfImport(materialGenerator: new ToonMaterials(), logger: new ConsoleLogger());
            var settings = new ImportSettings { AnimationMethod = AnimationMethod.Legacy, GenerateMipMaps = true };
            if (!await gltf.Load(bytes, url, settings)) throw new Exception($"{url}: nicht lesbar");

            var model = new GameObject("Modell").transform;
            model.SetParent(root.transform, false);
            var instantiator = new GameObjectInstantiator(gltf, model, settings: new InstantiationSettings
            {
                SceneObjectCreation = SceneObjectCreation.Always,
                SkinUpdateWhenOffscreen = true,
                Mask = ComponentType.Mesh | ComponentType.Animation
            });
            if (!await gltf.InstantiateMainSceneAsync(instantiator)) throw new Exception($"{url}: keine Szene");

            var animation = root.GetComponentInChildren<Animation>(true) ?? throw new Exception($"{url}: keine Clips");
            animation.playAutomatically = false;
            animation.cullingType = AnimationCullingType.AlwaysAnimate;
            var nodes = root.GetComponentsInChildren<Transform>(true).GroupBy(t => t.name).ToDictionary(g => g.Key, g => g.First());

            // The first option of each look (Mili: the dress, not the bikini); colours and maps start as in the file.
            foreach (var look in doc.nodes.Where(n => n.extras?.looks != null).SelectMany(n => n.extras.looks))
            {
                var first = look.options?.FirstOrDefault();
                if (first == null) continue;
                foreach (var name in first.hide ?? new string[0]) if (nodes.TryGetValue(name, out var t)) t.gameObject.SetActive(false);
                foreach (var name in first.show ?? new string[0]) if (nodes.TryGetValue(name, out var t)) t.gameObject.SetActive(true);
            }

            // No comic outline (as in the app): an inverted hull of the body would show through the dress.
            foreach (var r in root.GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                r.shadowCastingMode = ShadowCastingMode.On;
                r.updateWhenOffscreen = true;
                var mesh = r.sharedMesh;
                if (!mesh) continue;
                foreach (var (shape, weight) in spec.face)
                {
                    int index = mesh.GetBlendShapeIndex(shape);
                    if (index >= 0) r.SetBlendShapeWeight(index, weight); // glTFast's shapes reach full strength at 1
                }
                if (mesh.HasVertexAttribute(VertexAttribute.Color)) foreach (var m in r.sharedMaterials) if (m) m.SetFloat("_VertexColor", 1f);
                // Hair cards, lashes and brows (alpha mask) cast no shadow: on the hair itself it shows as dark bands.
                if (r.sharedMaterials.Any(m => m && m.GetFloat("_Cutoff") > 0f)) r.shadowCastingMode = ShadowCastingMode.Off;
            }

            var rig = animation.gameObject.AddComponent<LabRig>();
            rig.Setup(doc, nodes);

            // Height and footing from the first frame of its standing clip (the rest pose is a T-pose).
            var idle = animation.Cast<AnimationState>().FirstOrDefault(s => s.name.ToLowerInvariant() == "idle")?.clip
                ?? throw new Exception($"{url}: kein Stand-Clip");
            var rest = root.GetComponentsInChildren<Transform>(true).Select(t => (t, t.localPosition, t.localRotation, t.localScale)).ToArray();
            idle.SampleAnimation(animation.gameObject, 0f);
            float low = float.MaxValue, high = float.MinValue;
            foreach (var r in root.GetComponentsInChildren<SkinnedMeshRenderer>(false))
            {
                var baked = new Mesh();
                r.BakeMesh(baked, true);
                foreach (var v in baked.vertices) { float y = model.InverseTransformPoint(r.transform.TransformPoint(v)).y; low = Mathf.Min(low, y); high = Mathf.Max(high, y); }
                Object.Destroy(baked);
            }
            foreach (var (t, p, q, s) in rest) { t.localPosition = p; t.localRotation = q; t.localScale = s; }
            float scale = Height / Mathf.Max(0.5f, high - low);
            model.localScale = Vector3.one * scale;
            model.localPosition = Vector3.down * (low * scale);
            Debug.Log($"[GSG] {spec.id}: geladen, Stand {low:0.000}…{high:0.000} → {Height} m, {animation.GetClipCount()} Clips");
        }

        // ---- the file's extras (glTFast does not read them): springs, followers, looks ----

        [Serializable] public class Doc { public DocNode[] nodes = { }; }
        [Serializable] public class DocNode { public string name; public DocExtras extras; }
        [Serializable] public class DocExtras { public DocSpring spring; public DocFollow follow; public DocLook[] looks; }
        [Serializable] public class DocSpring { public float[] tip; public float gain; }
        [Serializable] public class DocFollow { public string bone; public float share = 0.5f; }
        [Serializable] public class DocLook { public string id; public DocOption[] options; }
        [Serializable] public class DocOption { public string id; public string[] show, hide; }

        /// <summary>The JSON chunk of a glTF-binary file, read for the extras only.</summary>
        static Doc Extras(byte[] glb)
        {
            if (glb.Length < 20 || BitConverter.ToUInt32(glb, 0) != 0x46546C67) throw new Exception("kein glTF-Binary");
            int length = (int)BitConverter.ToUInt32(glb, 12);
            var json = System.Text.Encoding.UTF8.GetString(glb, 20, length);
            return JsonUtility.FromJson<Doc>(json) ?? new Doc();
        }

        /// <summary>glTF materials as GSG/Toon: base colour and map (with KHR_texture_transform), alpha mask, sides.</summary>
        class ToonMaterials : IMaterialGenerator
        {
            readonly Material look;

            public ToonMaterials()
            {
                // Max' figure material carries the figure settings (shadow tint, rim); its palette is replaced.
                var source = Resources.Load<Material>("GSG/Materials/Figur_rig_max");
                look = source ? new Material(source) : new Material(Shader.Find("GSG/Toon"));
                look.SetTexture("_BaseMap", Texture2D.whiteTexture);
                look.SetColor("_BaseColor", Color.white);
                look.SetFloat("_EdgeWidth", 0f);
                look.SetFloat("_OutfitOn", 0f);
            }

            public void SetLogger(ICodeLogger logger) { }

            public Material GetDefaultMaterial(bool pointsSupport = false) => new Material(look);

            public Material GenerateMaterial(GLTFast.Schema.MaterialBase gltfMaterial, IGltfReadable gltf, bool pointsSupport = false)
            {
                var m = new Material(look) { name = gltfMaterial.name };
                var pbr = gltfMaterial.PbrMetallicRoughness;
                m.SetColor("_BaseColor", (pbr != null ? pbr.BaseColor : Color.white).gamma);
                var info = pbr?.BaseColorTexture;
                var texture = info != null && info.index >= 0 ? gltf.GetTexture(info.index) : null;
                if (texture)
                {
                    m.SetTexture("_BaseMap", texture);
                    // glTFast flips v on import: scale s and offset o of the file become (s, 1 - o - s) in v.
                    var tt = info.Extensions?.KHR_texture_transform;
                    var st = new Vector4(1f, 1f, 0f, 0f);
                    if (tt != null)
                    {
                        if (tt.scale != null && tt.scale.Length == 2) { st.x = tt.scale[0]; st.y = tt.scale[1]; }
                        float ox = tt.offset != null && tt.offset.Length == 2 ? tt.offset[0] : 0f, oy = tt.offset != null && tt.offset.Length == 2 ? tt.offset[1] : 0f;
                        st.z = ox; st.w = 1f - oy - st.y;
                    }
                    m.SetVector("_BaseMap_ST", st);
                }
                m.SetFloat("_Cutoff", gltfMaterial.GetAlphaMode() == GLTFast.Schema.MaterialBase.AlphaMode.Mask ? Mathf.Max(0.01f, gltfMaterial.alphaCutoff) : 0f);
                m.SetFloat("_Cull", gltfMaterial.doubleSided ? (float)CullMode.Off : (float)CullMode.Back);
                return m;
            }
        }
    }

    /// <summary>
    /// Procedural parts of an admin figure after its clip, as in the app (riggedFigure.ts): breast bones swing on
    /// damped springs towards a lagging tip (BREAST_SPRING; off with reduced motion), helper bones turn part of the
    /// way with another bone (Mili's GluteL/R follow each thigh). Rest poses are taken when the template is built.
    /// </summary>
    public class LabRig : MonoBehaviour
    {
        const float Hz = 3f, Damping = 0.38f, MaxAngle = 0.38f;

        [SerializeField] Transform[] springs = { };
        [SerializeField] Vector3[] tips = { };
        [SerializeField] Quaternion[] springRest = { };
        [SerializeField] Transform[] followBones = { }, followTargets = { };
        [SerializeField] float[] shares = { };
        /// <summary>Response of a spring to the same lag (extras spring.gain, default 1), within the same angular limit.</summary>
        [SerializeField] float[] gains = { };
        [SerializeField] Quaternion[] followRest = { }, targetRestInverse = { };

        Vector3[] pos, vel, last;
        bool[] ready;

        public void Setup(LabFigures.Doc doc, Dictionary<string, Transform> nodes)
        {
            var s = new List<(Transform, Vector3, float)>();
            var f = new List<(Transform, Transform, float)>();
            foreach (var n in doc.nodes)
            {
                if (n.name == null || !nodes.TryGetValue(n.name, out var bone)) continue;
                var tip = n.extras?.spring?.tip;
                // glTF's right-handed frame → Unity's (x mirrored, as glTFast does for nodes).
                if (n.name == "BreastL" || n.name == "BreastR")
                    s.Add((bone, tip != null && tip.Length == 3 ? new Vector3(-tip[0], tip[1], tip[2]) : new Vector3(0f, 0f, 0.1f),
                        n.extras?.spring != null && n.extras.spring.gain > 0f ? n.extras.spring.gain : 1f));
                var follow = n.extras?.follow;
                if (follow != null && !string.IsNullOrEmpty(follow.bone) && nodes.TryGetValue(follow.bone, out var target))
                    f.Add((bone, target, follow.share));
            }
            springs = s.Select(x => x.Item1).ToArray();
            tips = s.Select(x => x.Item2).ToArray();
            gains = s.Select(x => x.Item3).ToArray();
            springRest = springs.Select(b => b.localRotation).ToArray();
            followBones = f.Select(x => x.Item1).ToArray();
            followTargets = f.Select(x => x.Item2).ToArray();
            shares = f.Select(x => x.Item3).ToArray();
            followRest = followBones.Select(b => b.localRotation).ToArray();
            targetRestInverse = followTargets.Select(b => Quaternion.Inverse(b.localRotation)).ToArray();
        }

        void LateUpdate()
        {
            for (int i = 0; i < followBones.Length; i++)
            {
                if (!followBones[i] || !followTargets[i]) continue;
                var turn = targetRestInverse[i] * followTargets[i].localRotation;
                followBones[i].localRotation = followRest[i] * Quaternion.Slerp(Quaternion.identity, turn, shares[i]);
            }
            Springs(Time.deltaTime);
        }

        void Springs(float dt)
        {
            if (springs.Length == 0) return;
            for (int i = 0; i < springs.Length; i++) if (springs[i]) springs[i].localRotation = springRest[i];
            if (Fx.Reduced || !(dt > 0f)) return;
            if (pos == null) { pos = new Vector3[springs.Length]; vel = new Vector3[springs.Length]; last = new Vector3[springs.Length]; ready = new bool[springs.Length]; }
            dt = Mathf.Min(dt, 0.05f);
            float w = 2f * Mathf.PI * Hz, k = w * w, c = 2f * Damping * w;
            for (int i = 0; i < springs.Length; i++)
            {
                var bone = springs[i];
                if (!bone) continue;
                var origin = bone.position;
                var target = bone.TransformPoint(tips[i]);
                float reach = Vector3.Distance(target, origin);
                if (!ready[i] || Vector3.Distance(target, last[i]) > 4f * reach) { pos[i] = target; vel[i] = Vector3.zero; last[i] = target; ready[i] = true; continue; }
                // Damped towards the moving tip (relative to its velocity: steady motion leaves no lag).
                var vt = (target - last[i]) / dt;
                int steps = Mathf.CeilToInt(dt * 240f);
                float h = dt / steps;
                for (int n = 1; n <= steps; n++)
                {
                    var now = Vector3.Lerp(last[i], target, (float)n / steps) - pos[i];
                    var acc = (vt - vel[i]) * c + now * k;
                    vel[i] += acc * h; pos[i] += vel[i] * h;
                }
                last[i] = target;
                var swing = Quaternion.FromToRotation((target - origin).normalized, (pos[i] - origin).normalized);
                float angle = 2f * Mathf.Acos(Mathf.Min(1f, Mathf.Abs(swing.w)));
                float gain = i < gains.Length ? gains[i] : 1f;
                if (angle > 2.5f * MaxAngle)
                {
                    swing = Quaternion.Slerp(swing, Quaternion.identity, 1f - 2.5f * MaxAngle / angle); angle = 2.5f * MaxAngle;
                    pos[i] = swing * (target - origin) + origin; vel[i] *= 0.5f;
                }
                if (angle > 1e-6f) swing = Quaternion.Slerp(swing, Quaternion.identity, 1f - MaxAngle * (float)Math.Tanh(gain * angle / MaxAngle) / angle);
                var parent = bone.parent ? bone.parent.rotation : Quaternion.identity;
                bone.localRotation = Quaternion.Inverse(parent) * swing * parent * springRest[i];
            }
        }
    }
}

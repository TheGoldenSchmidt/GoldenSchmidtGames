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
    /// Figures outside the build: those of the games (shared/characters.ts) with a file in models/lab/. The first figure that
    /// needs one loads the app's own file (public/models/lab/*.glb, next to the build on the same server, in GSG Console
    /// from its package) with glTFast, so every player keeps the small download and Unity always shows the app's current version.
    /// Materials become GSG/Toon (base map, alpha mask, two sides, vertex colours, glow map; "tint" takes the player's colour). A figure on the skeleton
    /// of an own figure of the build plays that figure's states, its fight clips included (<see cref="Spec.rig"/>);
    /// one with a skeleton of its own keeps the clips of its file (legacy Animation, played by <see cref="Figure"/>)
    /// and loads its fight clips from a second file (<see cref="Spec.fight"/>). The first option of each look of the
    /// file is shown (Mili: dress, mandarin, brown hair) and <see cref="LabRig"/> adds the breast springs and the
    /// followers from the file's extras and moves the capes. A phone draws them with about a quarter of the triangles
    /// (<see cref="Lighter"/>), except in Golden Kombat with its two fighters up close. Until the file is there (or if it fails) Wikinger Max stands in.
    /// </summary>
    public static class LabFigures
    {
        public class Spec
        {
            public string id, file;
            /// <summary>Figure of the build whose skeleton (Max_Rig) and states this one shares.</summary>
            public string rig;
            /// <summary>File with the fight clips of a figure with a skeleton of its own.</summary>
            public string fight;
            /// <summary>Morph weights (0…1) of a delivered face, as in the app (riggedFigure.ts RIGGED_SPECS).</summary>
            public (string shape, float weight)[] face = { };
        }

        public static readonly Spec[] Specs =
        {
            new Spec { id = "lab_mili", file = "lab/mili", fight = "lab/mili.fight" },
            new Spec { id = "lab_schmidt_forge", file = "lab/schmidt_forge", rig = "rig_max" },
            new Spec { id = "lab_max_forge", file = "lab/wikinger_forge", rig = "rig_max" },
            new Spec { id = "lab_kroesus", file = "lab/kroesus", rig = "rig_max" },
            new Spec { id = "lab_goldie_forge", file = "lab/goldie_forge", rig = "rig_max" },
            new Spec { id = "lab_lil_forge", file = "lab/lil_forge", rig = "rig_max" }
        };

        public static bool Known(string id) => Array.Exists(Specs, s => s.id == id);

        /// <summary>Standing height in Unity: the whole figure (hair included) as tall as the base humans.</summary>
        const float Height = 1.6f;

        class Entry { public GameObject template; public bool done; public readonly List<Action<GameObject>> waiting = new List<Action<GameObject>>(); }
        static readonly Dictionary<string, Entry> entries = new Dictionary<string, Entry>();
        static Transform shelf;

        /// <summary>A fresh cache on every start (the editor keeps statics between play sessions, the templates not).</summary>
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Reset() { entries.Clear(); shelf = null; Game = null; }

        /// <summary>Scene that is about to open; before the first one <see cref="Preload"/> would not know it.</summary>
        public static string Game;

#if UNITY_STANDALONE && !UNITY_EDITOR
        static bool Full => true; // a PC on a TV
#else
        static bool Full => (Game ?? UnityEngine.SceneManagement.SceneManager.GetActiveScene().name) == GameSwitch.Scene("goldenkombat");
#endif

        /// <summary>Starts loading early (the app's own figure, when a game opens).</summary>
        public static void Preload(string id) { if (Known(id)) Request(id, null); }

        /// <summary>Hands over the loaded figure (at once when loaded, else later; null if it cannot be loaded).</summary>
        public static void Request(string id, Action<GameObject> ready)
        {
            var spec = Array.Find(Specs, s => s.id == id);
            if (spec == null) { ready?.Invoke(null); return; }
            bool full = Full; string key = full ? id + " voll" : id;
            if (!entries.TryGetValue(key, out var entry))
            {
                entry = entries[key] = new Entry();
                Load(spec, entry, full);
            }
            if (entry.done) ready?.Invoke(entry.template);
            else if (ready != null) entry.waiting.Add(ready);
        }

        /// <summary>The figure's file next to the build: /unity/spiele/ → /models/…; otherwise a <see cref="Local"/> file.</summary>
        static Uri UrlOf(string file, string type = ".glb")
        {
            var page = Application.absoluteURL;
            if (!string.IsNullOrEmpty(page) && page.StartsWith("http")) return new Uri(new Uri(page), $"../../models/{file}{type}");
            var local = Local(file + type);
            return local == null ? null : new Uri(local);
        }

        /// <summary>In the editor the repository's public folder, on a PC the package's copy (scripts/unity-console-build.mjs).</summary>
        static string Local(string file) =>
#if UNITY_EDITOR
            System.IO.Path.GetFullPath(System.IO.Path.Combine(Application.dataPath, $"../../../public/models/{file}"));
#elif UNITY_STANDALONE
            System.IO.Path.Combine(Application.streamingAssetsPath, "Console", "models", file);
#else
            null;
#endif

        static async void Load(Spec spec, Entry entry, bool full)
        {
            GameObject template = null;
            try { template = await Build(spec, full); }
            catch (Exception e) { Debug.LogWarning($"[GSG] {spec.id}: {e.Message}"); }
            entry.template = template;
            entry.done = true;
            foreach (var ready in entry.waiting) ready(template);
            entry.waiting.Clear();
        }

        static async System.Threading.Tasks.Task<GameObject> Build(Spec spec, bool full)
        {
            var url = UrlOf(spec.file) ?? throw new Exception("keine Adresse");
            var bytes = await Bytes(url);
            var doc = Extras(bytes);
            // Without its fight clips the figure still plays everything else.
            AnimationClip[] fight = null;
            if (spec.fight != null)
            {
                try { fight = await Clips(UrlOf(spec.fight)); }
                catch (Exception e) { Debug.LogWarning($"[GSG] {spec.id}: {e.Message}"); }
            }

            // Without its shorter list the figure is drawn in full.
            byte[] list = null;
            if (!full)
            {
                try { list = await Bytes(UrlOf(spec.file, ".light.bin")); }
                catch (Exception e) { Debug.LogWarning($"[GSG] {spec.id}: {e.Message}"); }
            }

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
            try { await Assemble(spec, url, bytes, list, doc, fight, root); return root; }
            catch { Object.Destroy(root); throw; }
            finally { shelf.gameObject.SetActive(false); }
        }

        static async System.Threading.Tasks.Task<byte[]> Bytes(Uri url)
        {
            using var request = UnityWebRequest.Get(url);
            var op = request.SendWebRequest();
            while (!op.isDone) await System.Threading.Tasks.Task.Yield();
            if (request.result != UnityWebRequest.Result.Success) throw new Exception($"{url}: {request.error}");
            return request.downloadHandler.data;
        }

        /// <summary>The clips of an animation file; they address the bones by the same node chain as the figure's own file.</summary>
        static async System.Threading.Tasks.Task<AnimationClip[]> Clips(Uri url)
        {
            var gltf = new GltfImport(materialGenerator: new ToonMaterials(), logger: new ConsoleLogger());
            if (!await gltf.Load(await Bytes(url), url, new ImportSettings { AnimationMethod = AnimationMethod.Legacy })) throw new Exception($"{url}: nicht lesbar");
            return gltf.GetAnimationClips() ?? throw new Exception($"{url}: keine Clips");
        }

        /// <summary>Game states of the fight clips that are not called like their clip (GSGSetup.FightStates, CombatClip.State).</summary>
        static readonly Dictionary<string, string[]> FightStates = new Dictionary<string, string[]>
        {
            ["punch"] = new[] { "k_jab" }, ["cheer"] = new[] { "k_victory", "k_cheer" },
            ["slideStart"] = new[] { "k_slide" }, ["shieldBreak"] = new[] { "k_break" }
        };

        /// <summary>
        /// Gives the figure the states of an own figure of the build. The clips address the bones by their path from the
        /// animator, so the skeleton moves below the same chain of nodes as in that figure.
        /// </summary>
        static void Share(string rig, Animation animation, Dictionary<string, Transform> nodes)
        {
            var prefab = Resources.Load<GameObject>("GSG/Figures/" + rig);
            var source = prefab ? prefab.GetComponent<Figure>().animator : null;
            const string top = "Max_Rig";
            var bones = source ? source.GetComponentsInChildren<Transform>(true).FirstOrDefault(t => t.name == top) : null;
            if (!bones || !nodes.TryGetValue(top, out var skeleton)) throw new Exception($"kein Skelett von {rig}");
            var chain = new Stack<Transform>();
            for (var t = bones.parent; t && t != source.transform; t = t.parent) chain.Push(t);
            var holder = animation.gameObject;
            Object.DestroyImmediate(animation);
            if (nodes.TryGetValue(source.name, out var armature)) holder = armature.gameObject;
            var parent = holder.transform;
            foreach (var link in chain)
            {
                var node = new GameObject(link.name).transform;
                node.SetParent(parent, false);
                node.localPosition = link.localPosition; node.localRotation = link.localRotation; node.localScale = link.localScale;
                parent = node;
            }
            skeleton.SetParent(parent, false);
            var animator = holder.AddComponent<Animator>();
            animator.runtimeAnimatorController = source.runtimeAnimatorController;
            animator.applyRootMotion = false;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
        }

        static async System.Threading.Tasks.Task Assemble(Spec spec, Uri url, byte[] bytes, byte[] list, Doc doc, AnimationClip[] fight, GameObject root)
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

            if (list != null) Lighter(root.GetComponentsInChildren<SkinnedMeshRenderer>(true), list, spec.id);

            // The first option of each look (Mili: the dress in tangerine); colours and maps start as in the file.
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
            foreach (var clip in fight ?? new AnimationClip[0])
                foreach (var state in FightStates.TryGetValue(clip.name, out var names) ? names : new[] { "k_" + clip.name })
                    animation.AddClip(clip, state);
            int clips = animation.GetClipCount();
            if (spec.rig != null) Share(spec.rig, animation, nodes);
            Debug.Log($"[GSG] {spec.id}: geladen, Stand {low:0.000}…{high:0.000} → {Height} m, {(spec.rig == null ? $"{clips} Clips" : "Zustände von " + spec.rig)}");
        }

        /// <summary>
        /// Exchanges the meshes for ones with the app's shorter triangle lists (scripts/assets/build-light-figures.ts: vertex
        /// and index count of every mesh, then all indices). The browser moves the vertices of a figure on the processor, so
        /// those no triangle needs any more go, too. Lists of another state of the model are left alone.
        /// </summary>
        static void Lighter(SkinnedMeshRenderer[] parts, byte[] list, string id)
        {
            int head = parts.Length * 8, at = head;
            var places = new Dictionary<int, (int at, int count)>();
            for (int i = 0; i < parts.Length && head <= list.Length; i++)
            {
                int vertices = BitConverter.ToInt32(list, i * 8), count = BitConverter.ToInt32(list, i * 8 + 4);
                if (places.ContainsKey(vertices)) break;
                places[vertices] = (at, count); at += count * 2;
            }
            if (at != list.Length || places.Count != parts.Length || parts.Any(r => !r.sharedMesh || !r.sharedMesh.isReadable || r.sharedMesh.blendShapeCount > 0 || !places.ContainsKey(r.sharedMesh.vertexCount)))
            {
                Debug.LogWarning($"[GSG] {id}: Kurzliste passt nicht zum Modell");
                return;
            }
            foreach (var r in parts)
            {
                var full = r.sharedMesh; var (from, count) = places[full.vertexCount];
                var place = new int[full.vertexCount]; var kept = new List<int>(); var index = new ushort[count];
                for (int i = 0; i < count; i++)
                {
                    // glTFast mirrors x, so every triangle runs the other way round.
                    int corner = i % 3 == 0 ? i : i % 3 == 1 ? i + 1 : i - 1, v = BitConverter.ToUInt16(list, from + corner * 2);
                    if (place[v] == 0) { kept.Add(v); place[v] = kept.Count; }
                    index[i] = (ushort)(place[v] - 1);
                }
                var light = new Mesh { name = full.name };
                light.SetVertexBufferParams(kept.Count, full.GetVertexAttributes());
                using (var data = Mesh.AcquireReadOnlyMeshData(full))
                    for (int s = 0; s < full.vertexBufferCount; s++)
                    {
                        int size = full.GetVertexBufferStride(s);
                        var source = data[0].GetVertexData<byte>(s); var bytes = new byte[kept.Count * size];
                        for (int i = 0; i < kept.Count; i++) Unity.Collections.NativeArray<byte>.Copy(source, kept[i] * size, bytes, i * size, size);
                        light.SetVertexBufferData(bytes, 0, 0, bytes.Length, s);
                    }
                light.SetIndexBufferParams(count, IndexFormat.UInt16);
                light.SetIndexBufferData(index, 0, 0, count);
                light.SetSubMesh(0, new SubMeshDescriptor(0, count) { vertexCount = kept.Count, bounds = full.bounds }, MeshUpdateFlags.DontRecalculateBounds);
                light.bindposes = full.bindposes;
                light.bounds = full.bounds;
                r.sharedMesh = light;
                Object.Destroy(full);
            }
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
            /// <summary>Strength of a glow map: the games have no bloom that would carry the file's higher one.</summary>
            const float Glow = 1.2f;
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
                // Parts in the player's colour (Figure sets it): the brightness of the material is the share of that colour.
                if (gltfMaterial.name == "tint") { m.SetTexture("_OutfitMap", Texture2D.whiteTexture); m.SetFloat("_OutfitOn", 1f); }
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
                // Clear glass (the lenses of the glasses) is left out: the toon family is opaque.
                var alpha = gltfMaterial.GetAlphaMode();
                bool clear = alpha == GLTFast.Schema.MaterialBase.AlphaMode.Blend && pbr != null && pbr.BaseColor.a < 0.5f;
                m.SetFloat("_Cutoff", clear ? 1f : alpha == GLTFast.Schema.MaterialBase.AlphaMode.Mask ? Mathf.Max(0.01f, gltfMaterial.alphaCutoff) : 0f);
                // Krösus' molten cracks glow in the shade, too.
                var glow = gltfMaterial.EmissiveTexture;
                var glowMap = glow != null && glow.index >= 0 ? gltf.GetTexture(glow.index) : null;
                if (glowMap) { m.SetTexture("_GlowMap", glowMap); m.SetFloat("_GlowOn", Glow); }
                m.SetFloat("_Cull", gltfMaterial.doubleSided ? (float)CullMode.Off : (float)CullMode.Back);
                return m;
            }
        }
    }

    /// <summary>
    /// Procedural parts of an admin figure after its clip, as in the app (riggedFigure.ts): breast bones swing on
    /// damped springs towards a lagging tip (BREAST_SPRING; off with reduced motion), helper bones turn part of the
    /// way with another bone (Mili's GluteL/R follow each thigh), the forge figures' <see cref="Cape"/> swings. Rest poses
    /// are taken when the template is built. Runs after the games' own corrections of the pose (CombatPose).
    /// </summary>
    [DefaultExecutionOrder(100)]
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
        [SerializeField] Cape cape = new Cape();
        Transform stand;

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
            cape.Setup(nodes, transform);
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
            if (!cape.Worn) return;
            if (!stand) { var figure = GetComponentInParent<Figure>(); stand = figure ? figure.transform : transform; }
            cape.Tick(Time.deltaTime, stand.position.y);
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

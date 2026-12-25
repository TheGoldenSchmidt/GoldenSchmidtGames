using System.Linq;
using UnityEngine;

namespace GSG
{
    /// <summary>
    /// An approved figure (docs/approved-character-design.md): a base human (Malik) built from
    /// body_m.glb, a hairstyle and the shared clips of anims.glb,
    /// with the underwear in the player colour, or an own figure (Wikinger Max) with its own
    /// skeleton, clips and fixed palette; states it has no clip for stand. Prefabs are made by the editor setup; this component
    /// plays the clips (looping states and one-shot actions) and adds squash, lean and blink-free
    /// procedural life on top. Admin figures are not in the build: <see cref="LabFigures"/> loads the app's file, a
    /// base human stands in until it is there, then the figure swaps its model (<see cref="Changed"/>) and plays the
    /// states of the own figure whose skeleton it shares, or the clips of its files.
    /// </summary>
    public class Figure : MonoBehaviour
    {
        public static readonly string[] BaseIds = { "rig_malik" };
        /// <summary>Own figures with a prefab of their own (GSGSetup.OwnFigures).</summary>
        public static readonly string[] OwnIds = { "rig_max", "rig_sonnenschmied" };
        /// <summary>Every figure of the build, for bots.</summary>
        public static readonly string[] CastIds = BaseIds.Concat(OwnIds).ToArray();

        /// <summary>Whether a figure id can be shown here (base human, own figure, or admin figure loaded at runtime).</summary>
        public static bool Known(string id) => System.Array.IndexOf(BaseIds, id) >= 0 || System.Array.IndexOf(OwnIds, id) >= 0 || LabFigures.Known(id);

        /// <summary>
        /// Game state → clip of an admin figure (lower case, as in the app's OWN_LOOPS/OWN_SHOTS) and its speed, for
        /// states the file has no clip of the same name for (Codex' Mili names hers after the states, as in the app);
        /// every other state, and a clip the file lacks, stands (idle).
        /// </summary>
        static readonly System.Collections.Generic.Dictionary<string, (string clip, float speed)> LabStates = new System.Collections.Generic.Dictionary<string, (string, float)>
        {
            ["idle"] = ("idle", 1f), ["jog"] = ("run", 1f), ["sprint"] = ("run", 1.3f), ["air"] = ("air", 1f),
            ["jumpStart"] = ("jumpstart", 1f), ["land"] = ("land", 1f), ["jump"] = ("jump", 1f), ["punch"] = ("punch", 1f),
            ["k_jab"] = ("punch", 1.3f), ["k_cross"] = ("punch", 1.4f), ["k_hook"] = ("punch", 1f)
        };

        public Animator animator;
        /// <summary>Clips of an admin figure (legacy Animation of its loaded file) instead of the animator.</summary>
        public Animation legacy;
        public Transform visual;
        /// <summary>The loaded model of an admin figure has replaced the stand-in: bones looked up before are gone.</summary>
        public event System.Action Changed;
        Renderer[] bodies;
        Color outfit = Color.white;
        bool shown = true;
        string loop = "", shot = "";
        float shotUntil, squashT = 1f, leanX, leanZ;
        Vector3 lastVelocity;

        /// <summary>Spawns a figure; any other choice falls back to a base human by colour slot (as in the app).</summary>
        public static Figure Spawn(string characterId, int slot, Transform parent)
        {
            bool lab = LabFigures.Known(characterId);
            string id = Known(characterId) && !lab ? characterId : BaseIds[((slot % BaseIds.Length) + BaseIds.Length) % BaseIds.Length];
            var prefab = Resources.Load<GameObject>("GSG/Figures/" + id);
            GameObject go;
            if (prefab) go = Instantiate(prefab, parent, false);
            else
            {
                // Without the imported kit (should not happen in a build) a plain capsule keeps the game playable.
                go = GameObject.CreatePrimitive(PrimitiveType.Capsule);
                Destroy(go.GetComponent<Collider>());
                go.transform.SetParent(parent, false);
                go.transform.localPosition = Vector3.up * 0.8f; go.transform.localScale = new Vector3(0.6f, 0.8f, 0.6f);
            }
            go.name = "Figur " + id;
            var f = go.GetComponent<Figure>() ?? go.AddComponent<Figure>();
            f.Init(Palette.Player(slot));
            if (lab) { go.name = "Figur " + characterId; LabFigures.Request(characterId, f.Become); }
            return f;
        }

        /// <summary>The right hand (props in Super Schulterkampf), looked up anew after a model swap.</summary>
        public Transform Hand => hand ? hand : hand = GetComponentsInChildren<Transform>(true).FirstOrDefault(t => t.name == "hand_r" || t.name == "HandR" || t.name == "Hand.R");
        public Transform SpellHand => spellHand ? spellHand : spellHand = GetComponentsInChildren<Transform>(true).FirstOrDefault(t => t.name == "hand_l" || t.name == "HandL" || t.name == "Hand.L");
        Transform hand, spellHand;

        /// <summary>Swaps the stand-in base human for a loaded admin figure; keeps the base human if loading failed.</summary>
        void Become(GameObject template)
        {
            if (!this || !template) return;
            if (!visual || visual == transform)
            {
                visual = new GameObject("Visual").transform;
                visual.SetParent(transform, false);
            }
            foreach (Transform child in transform)
                if (child != visual) { child.gameObject.SetActive(false); Destroy(child.gameObject); }
            foreach (Transform child in visual) { child.gameObject.SetActive(false); Destroy(child.gameObject); }
            if (TryGetComponent<Renderer>(out var own)) own.enabled = false;
            var model = Instantiate(template, visual, false);
            model.name = "Modell";
            foreach (var t in model.GetComponentsInChildren<Transform>(true)) t.gameObject.layer = gameObject.layer;
            hand = spellHand = null;
            pausedSpeed = -1f;
            animator = model.GetComponentInChildren<Animator>(true);
            legacy = animator ? null : model.GetComponentInChildren<Animation>(true);
            bodies = model.GetComponentsInChildren<Renderer>();
            Tint();
            SetVisible(shown);
            var l = loop == "" ? "idle" : loop;
            loop = ""; shot = ""; shotUntil = 0f;
            Loop(l, 0f);
            Changed?.Invoke();
        }

        /// <summary>The clip of a state of an admin figure: of the same name, else by <see cref="LabStates"/>, else standing.</summary>
        AnimationState LegacyClip(string state, out float rate, out bool stands)
        {
            var (name, speed) = LabStates.TryGetValue(state, out var m) ? m : ("idle", 1f);
            string own = state.ToLowerInvariant();
            AnimationState clip = null, same = null, idle = null;
            foreach (AnimationState s in legacy)
            {
                var lower = s.name.ToLowerInvariant();
                if (lower == own) same = s;
                if (lower == name) clip = s;
                if (lower == "idle") idle = s;
            }
            var found = same != null ? same : clip != null ? clip : idle;
            rate = same == null && clip != null ? speed : 1f;
            stands = found == idle;
            return found;
        }

        /// <summary>Whether this figure has a clip or state of its own by this name (others would show a stand-in).</summary>
        public bool Has(string state)
        {
            if (animator) return animator.runtimeAnimatorController && animator.HasState(0, Animator.StringToHash(state));
            if (legacy) foreach (AnimationState s in legacy) if (string.Equals(s.name, state, System.StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        /// <summary>Plays a state's clip of an admin figure (legacy): loops wrap, one-shots hold their last frame.</summary>
        void PlayLegacy(string state, float fade, float speed, bool once, float offset = 0f)
        {
            var clip = LegacyClip(state, out float rate, out bool stands);
            if (clip == null) return;
            if (stands) once = false;
            clip.wrapMode = once ? WrapMode.ClampForever : WrapMode.Loop;
            clip.speed = speed * rate;
            bool restart = once || !legacy.IsPlaying(clip.name);
            legacy.CrossFade(clip.name, Mathf.Max(0f, fade), PlayMode.StopAll);
            if (restart && once) clip.time = offset;
        }

        void Init(Color player)
        {
            if (!animator && !legacy) animator = GetComponentInChildren<Animator>();
            if (!visual) visual = transform;
            bodies = GetComponentsInChildren<Renderer>();
            outfit = player;
            Tint();
            Loop("idle");
        }

        /// <summary>The player's colour on every part that takes it; a model loaded later needs it again.</summary>
        void Tint()
        {
            foreach (var r in bodies)
                foreach (var m in r.materials)
                    if (m.HasProperty("_OutfitOn") && m.GetFloat("_OutfitOn") > 0.5f) m.SetColor("_OutfitColor", outfit);
        }

        public void Loop(string state, float fade = 0.15f, float speed = 1f)
        {
            if (legacy)
            {
                if (Time.time < shotUntil) { loop = state; return; }
                if (loop == state && shot == "") { PlayLegacy(state, fade, speed, false); return; }
                loop = state; shot = "";
                PlayLegacy(state, fade, speed, false);
                return;
            }
            if (!animator) return;
            animator.speed = speed;
            if (Time.time < shotUntil) { loop = state; return; }
            if (loop == state && shot == "") return;
            loop = state; shot = "";
            animator.CrossFadeInFixedTime(state, fade);
        }

        /// <summary>A one-shot action (jump start, dash, hit, cheer); afterwards the current loop resumes.</summary>
        public void Shot(string state, float seconds, float fade = 0.08f, float speed = 1f, float offset = 0f)
        {
            if (legacy)
            {
                shot = state; shotUntil = Time.time + seconds;
                PlayLegacy(state, fade, speed, true, offset);
                return;
            }
            if (!animator) return;
            animator.speed = speed;
            shot = state; shotUntil = Time.time + seconds;
            animator.CrossFadeInFixedTime(state, fade, 0, offset);
        }

        /// <summary>Pose at the authoritative move time, including a late first network snapshot.</summary>
        public void Sample(string state, float phase)
        {
            if (!animator && !legacy) return;
            shotUntil = 0f; shot = ""; loop = "";
            if (legacy)
            {
                var clip = LegacyClip(state, out _, out _);
                if (clip == null) return;
                legacy.Stop();
                clip.wrapMode = WrapMode.ClampForever;
                clip.speed = 0f; clip.weight = 1f; clip.enabled = true;
                clip.normalizedTime = Mathf.Clamp(phase, 0f, .999f);
                // At once: the hit stop may switch the animation off before its next update.
                legacy.Sample();
                return;
            }
            animator.speed = 0f;
            animator.Play(state, 0, Mathf.Clamp(phase, 0f, .999f));
        }

        public void EndShot()
        {
            if (shot == "") return;
            shotUntil = 0f; var l = loop; loop = ""; shot = ""; Loop(l, 0.1f);
        }

        public void Squash() { squashT = 0f; }

        float pausedSpeed = -1f;

        /// <summary>Hit stop: the pose holds where it is until <see cref="Resume"/>.</summary>
        public void Pause()
        {
            if (legacy) { legacy.enabled = false; return; }
            if (pausedSpeed >= 0f || !animator) return;
            pausedSpeed = animator.speed;
            animator.speed = 0f;
        }

        public void Resume()
        {
            if (legacy) { legacy.enabled = true; return; }
            if (pausedSpeed < 0f) return;
            if (animator) animator.speed = pausedSpeed;
            pausedSpeed = -1f;
        }

        public void SetVisible(bool on) { shown = on; foreach (var r in bodies) if (r) r.enabled = on; }

        /// <summary>Called by the runner every frame with its world velocity for lean and squash.</summary>
        public void Tick(Vector3 velocity, float dt)
        {
            if (shot != "" && Time.time >= shotUntil) { shot = ""; var l = loop; loop = ""; Loop(l, 0.12f); }
            var accel = (velocity - lastVelocity) / Mathf.Max(dt, 1e-4f);
            lastVelocity = velocity;
            var local = transform.InverseTransformDirection(new Vector3(accel.x, 0f, accel.z));
            leanX = Ease.Damp(leanX, Mathf.Clamp(local.z * 0.35f, -7f, 7f), 8f, dt);
            leanZ = Ease.Damp(leanZ, Mathf.Clamp(-local.x * 0.25f, -5f, 5f), 8f, dt);
            squashT = Mathf.Min(1f, squashT + dt / 0.14f);
            float s = Fx.Reduced ? 0f : (1f - Ease.OutCubic(squashT)) * 0.16f;
            if (visual && visual != transform)
            {
                visual.localRotation = Quaternion.Euler(Fx.Reduced ? 0f : leanX, 0f, Fx.Reduced ? 0f : leanZ);
                visual.localScale = new Vector3(1f + s * 0.6f, 1f - s, 1f + s * 0.6f);
            }
        }
    }
}

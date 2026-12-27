using System.Collections.Generic;
using System.IO;
using System.Linq;
using GSG.Parcours;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.UIElements;

namespace GSG.EditorTools
{
    /// <summary>
    /// Reproducible project setup (menu "GSG" or batch): palette materials, UI panel settings,
    /// the base humans and own figures as prefabs with an animator, scenes, project settings
    /// and the shared WebGL player.
    /// </summary>
    public static class GSGSetup
    {
        const string Root = "Assets/GSG";
        const string Res = Root + "/Resources/GSG";
        public const string ParcoursScene = Root + "/Scenes/ParcoursProbe.unity";
        public const string LavaScene = Root + "/Scenes/FloorIsLava.unity";
        public const string RollScene = Root + "/Scenes/RollItUp.unity";
        public const string StartScene = Root + "/Scenes/Start.unity";
        static string GameScene(string name) => $"{Root}/Scenes/{name}.unity";
        /// <summary>Match games built by <see cref="BuildMatchScenes"/> (scene name = GameSwitch entry).</summary>
        static readonly string[] MatchScenes = { "SumoSmash", "BumperMayhem", "BombArena", "Schneeballschlacht", "TowerTumble", "TowerSurvival", "Tuerenlotto", "Kreiselkurs", "Standhaft", "TankTrouble", "Schulterkampf", "GoldenKombat", "KartAdventure", "TrickyTracks" };

        [MenuItem("GSG/1 Alles einrichten")]
        public static void All()
        {
            Materials();
            Panel();
            Figures();
            OwnFigures();
            Project();
            BuildParcoursScene();
            BuildLavaScene();
            BuildRollItUpScene();
            BuildStartScene();
            BuildMatchScenes();
            Project();
            AssetDatabase.SaveAssets();
            Debug.Log("[GSG] Einrichtung fertig.");
        }

        // ---- materials ---------------------------------------------------------------------

        static Color CourseShadow => new Color(0.52f, 0.46f, 0.82f);
        static Color TempleShadow => new Color(0.6f, 0.36f, 0.42f);

        static Material Asset(string name, string shader)
        {
            var path = $"{Res}/Materials/{name}.mat";
            var m = AssetDatabase.LoadAssetAtPath<Material>(path);
            var s = Shader.Find(shader);
            if (!s) throw new System.Exception("Shader fehlt: " + shader);
            if (!m) { m = new Material(s); AssetDatabase.CreateAsset(m, path); }
            m.shader = s;
            m.enableInstancing = true;
            EditorUtility.SetDirty(m);
            return m;
        }

        static Material Toon(string name, Color color, float edge = 1.4f, int pattern = 0, Color? patternColor = null, float scale = 1f, float rim = 0.22f, Color? shadow = null)
        {
            var m = Asset(name, "GSG/Toon");
            m.SetColor("_BaseColor", color);
            m.SetColor("_ShadowTint", shadow ?? CourseShadow);
            m.SetFloat("_EdgeWidth", edge);
            m.SetColor("_EdgeColor", Palette.Ink);
            m.SetFloat("_Pattern", pattern);
            m.SetColor("_PatternColor", patternColor ?? new Color(0f, 0f, 0f, 0f));
            m.SetFloat("_PatternScale", scale);
            m.SetFloat("_RimPower", rim);
            m.SetColor("_EmissionColor", Color.black);
            m.SetFloat("_OutfitOn", 0f);
            return m;
        }

        static Color Darker(Color c, float k) => new Color(c.r * k, c.g * k, c.b * k, 0.14f);

        [MenuItem("GSG/2 Materialien")]
        public static void Materials()
        {
            Directory.CreateDirectory($"{Res}/Materials");
            // Course looks (colours of the online parcours) with subtle patterns that read speed and grip.
            Toon("Floor", Palette.Floor, 1.4f, 1, Darker(Palette.Floor, 0.8f), 2f);
            Toon("Wall", Palette.Wall);
            Toon("Door", Palette.Door, 1.6f, 3, Darker(Palette.Door, 0.85f), 0.6f);
            Toon("Pusher", Palette.Pusher, 1.6f, 3, new Color(1f, 0.97f, 0.9f, 0.35f), 0.5f);
            Toon("Belt", Palette.Belt, 1.2f, 2, Palette.WithAlpha(Palette.Accent, 0.55f), 1.4f);
            Toon("Step", Palette.Step);
            Toon("Seesaw", Palette.Seesaw, 1.4f, 3, Darker(Palette.Seesaw, 0.75f), 0.8f);
            Toon("Tile", Palette.Tile);
            Toon("Roller", Palette.Roller, 0f, 0, null, 1f, 0.3f);
            Toon("Ledge", Palette.Ledge, 1.4f, 1, Darker(Palette.Ledge, 0.85f), 1f);
            Toon("Finish", Palette.Finish, 1.2f, 1, Palette.WithAlpha(Palette.Ink, 0.85f), 1f);
            Toon("FinishBanner", Palette.Finish, 1.2f, 1, Palette.WithAlpha(Palette.Ink, 0.9f), 0.4f);
            Toon("Trap", Palette.Trap, 1.4f, 3, Darker(Palette.Trap, 0.8f), 0.45f);
            Toon("Hold", Palette.Hold, 1.4f, 1, Darker(Palette.Hold, 0.85f), 0.85f);
            Toon("BarLow", Palette.BarLow, 1.4f, 3, new Color(1f, 1f, 1f, 0.3f), 0.5f);
            Toon("BarHigh", Palette.BarHigh, 1.4f, 3, Palette.WithAlpha(Palette.Ink, 0.25f), 0.5f);
            Toon("Flag", Palette.Paper, 0f);
            Toon("Ink", Palette.Ink, 0f, 0, null, 1f, 0.1f);
            Toon("Depth", Palette.Night, 0f, 1, new Color(0.15f, 0.13f, 0.42f, 1f), 12f, 0f);
            foreach (var (name, c) in new[] { ("WallDeco", Palette.Wall), ("DoorDeco", Palette.Door), ("SeesawDeco", Palette.Seesaw), ("HoldDeco", Palette.Hold), ("LedgeDeco", Palette.Ledge) })
                Toon(name, c, 0f, 3, Darker(c, 0.8f), 2.5f, 0.3f);

            // Temple of Floor is Lava.
            Toon("Stone", Palette.Stone, 1.6f, 0, null, 1f, 0.18f, TempleShadow).SetColor("_EdgeColor", new Color(0.42f, 0.24f, 0.16f));
            Toon("StoneDark", Color.Lerp(Palette.Stone, Palette.StoneShadow, 0.55f), 0f, 3, Darker(Palette.StoneShadow, 0.8f), 1.2f, 0.12f, TempleShadow);
            Toon("Rune", Palette.Rune, 0f, 0, null, 1f, 0f, TempleShadow).SetColor("_EmissionColor", Palette.Rune * 1.4f);

            var goo = Asset("Goo", "GSG/Glow");
            goo.SetColor("_HotColor", new Color(0.75f, 2.6f, 0.45f));
            goo.SetColor("_CrustColor", new Color(0.12f, 0.42f, 0.1f));
            goo.SetFloat("_Scale", 2.2f); goo.SetVector("_Flow", new Vector4(0.18f, 0.08f, 0f, 0f)); goo.SetFloat("_Contrast", 1.4f);
            var lava = Asset("Lava", "GSG/Glow");
            lava.SetColor("_HotColor", new Color(4.2f, 1.5f, 0.32f));
            lava.SetColor("_CrustColor", new Color(0.4f, 0.05f, 0.02f));
            lava.SetFloat("_Scale", 3.2f); lava.SetVector("_Flow", new Vector4(0.1f, 0.05f, 0f, 0f)); lava.SetFloat("_Contrast", 1.9f);

            var sky = Asset("Sky", "GSG/Sky");
            sky.SetColor("_Top", Palette.SkyTop); sky.SetColor("_Horizon", Palette.SkyHorizon); sky.SetColor("_Bottom", Palette.SkyBottom);
            sky.SetColor("_SunColor", Palette.Sun); sky.SetFloat("_SunSize", 28f);
            // Roll It Up!: the violet evening gradient of the web Bauschale (src/three/rollingTray.ts).
            var roll = Asset("RollSky", "GSG/Sky");
            roll.SetColor("_Top", Palette.Hex("#4a47a6")); roll.SetColor("_Horizon", Palette.Hex("#d9b8ee"));
            roll.SetColor("_Bottom", Palette.Hex("#7f9be8")); roll.SetColor("_SunColor", Palette.Sun); roll.SetFloat("_SunSize", 18f);
            var night = Asset("NightSky", "GSG/Sky");
            night.SetColor("_Top", Palette.Hex("#0d0b2e")); night.SetColor("_Horizon", Palette.Hex("#5a3a9a"));
            night.SetColor("_Bottom", Palette.Hex("#140f3a")); night.SetColor("_SunColor", Palette.Hex("#ff86c8")); night.SetFloat("_SunSize", 6f);
            var temple = Asset("TempleSky", "GSG/Sky");
            temple.SetColor("_Top", new Color(0.09f, 0.03f, 0.04f)); temple.SetColor("_Horizon", new Color(0.55f, 0.16f, 0.07f));
            temple.SetColor("_Bottom", new Color(0.3f, 0.06f, 0.02f)); temple.SetColor("_SunColor", Palette.LavaGlow); temple.SetFloat("_SunSize", 6f);
            RaceSkies();

            var soft = Asset("ParticleSoft", "GSG/Particle"); soft.SetFloat("_Square", 0f); soft.SetFloat("_Softness", 0.3f); soft.SetFloat("_Boost", 1f);
            var square = Asset("ParticleSquare", "GSG/Particle"); square.SetFloat("_Square", 1f); square.SetFloat("_Softness", 0.04f); square.SetFloat("_Boost", 1f);
            var glow = Asset("ParticleGlow", "GSG/Particle"); glow.SetFloat("_Square", 0f); glow.SetFloat("_Softness", 0.45f); glow.SetFloat("_Boost", 2.6f);
            Asset("Effect", "GSG/Effect"); Asset("Flame", "GSG/Flame"); Asset("Ember", "GSG/Ember");
            var outline = Asset("Outline", "GSG/Outline"); outline.SetColor("_OutlineColor", Palette.Ink); outline.SetFloat("_OutlineWidth", 0.012f);
            AssetDatabase.SaveAssets();
        }

        /// <summary>Evening over the golden canyon (GoldenSchmidts Tricky Tracks) and a clear sea morning (GoldenSchmidts Kart Adventure).</summary>
        static void RaceSkies()
        {
            var dusk = Asset("DuskSky", "GSG/Sky");
            dusk.SetColor("_Top", Palette.Hex("#3b2a86")); dusk.SetColor("_Horizon", Palette.Hex("#ffa869"));
            dusk.SetColor("_Bottom", Palette.Hex("#c4627a")); dusk.SetColor("_SunColor", Palette.Hex("#ffe3a0")); dusk.SetFloat("_SunSize", 9f);
            var sea = Asset("SeaSky", "GSG/Sky");
            sea.SetColor("_Top", Palette.Hex("#1677ee")); sea.SetColor("_Horizon", Palette.Hex("#bfeaff"));
            sea.SetColor("_Bottom", Palette.Hex("#6cc4e8")); sea.SetColor("_SunColor", Palette.Hex("#fff2c4")); sea.SetFloat("_SunSize", 7f);
        }

        /// <summary>Skies and scenes of the two racing games only.</summary>
        [MenuItem("GSG/11 Rennspiele")]
        public static void BuildRaces()
        {
            RaceSkies();
            BuildMatchScene("KartAdventure"); BuildMatchScene("TrickyTracks");
            Project();
            AssetDatabase.SaveAssets();
        }

        // ---- UI ----------------------------------------------------------------------------

        [MenuItem("GSG/3 UI-Panel")]
        public static void Panel()
        {
            var path = $"{Res}/UI/Panel.asset";
            var panel = AssetDatabase.LoadAssetAtPath<PanelSettings>(path);
            if (!panel) { panel = ScriptableObject.CreateInstance<PanelSettings>(); AssetDatabase.CreateAsset(panel, path); }
            panel.themeStyleSheet = AssetDatabase.LoadAssetAtPath<ThemeStyleSheet>($"{Res}/UI/Theme.tss");
            panel.scaleMode = PanelScaleMode.ScaleWithScreenSize;
            panel.referenceResolution = new Vector2Int(420, 860);
            panel.screenMatchMode = PanelScreenMatchMode.MatchWidthOrHeight;
            panel.match = 0.5f;
            panel.sortingOrder = 10;
            EditorUtility.SetDirty(panel);
            AssetDatabase.SaveAssets();
        }

        // ---- figures -----------------------------------------------------------------------

        struct Human { public string id, body, skin, hair; public bool beard; public Color hairColor; }

        static readonly Human[] Humans =
        {
            new Human { id = "rig_malik", body = "m", skin = "dark", hair = "buzzed", beard = true, hairColor = Palette.Hex("#1f1714") }
        };

        [MenuItem("GSG/4 Figuren")]
        public static void Figures()
        {
            var clips = Clips();
            var controller = Controller(clips);
            var tex = $"{Root}/Models/tex/";
            Texture2D T(string n) => AssetDatabase.LoadAssetAtPath<Texture2D>(tex + n);
            var outline = AssetDatabase.LoadAssetAtPath<Material>($"{Res}/Materials/Outline.mat");
            foreach (var h in Humans)
            {
                var body = Toon($"Figur_{h.body}_{h.skin}", Color.white, 0f, 0, null, 1f, 0.18f);
                body.SetTexture("_BaseMap", T($"body_{h.body}_{h.skin}.jpg"));
                body.SetTexture("_OutfitMap", T($"outfit_{h.body}.png"));
                body.SetFloat("_OutfitOn", 1f);
                var eyes = Toon("Figur_Augen", Color.white, 0f, 0, null, 1f, 0.1f);
                eyes.SetTexture("_BaseMap", T("eye.jpg"));
                var hair = Toon($"Figur_Haar_{h.id}", h.hairColor, 0f, 0, null, 1f, 0.15f);
                hair.SetTexture("_BaseMap", T(h.body == "m" ? "hair_1.jpg" : "hair_2.jpg"));

                var source = AssetDatabase.LoadAssetAtPath<GameObject>($"{Root}/Models/body_{h.body}.glb");
                var root = new GameObject(h.id);
                var visual = new GameObject("Visual").transform;
                visual.SetParent(root.transform, false);
                var model = (GameObject)Object.Instantiate(source, visual);
                model.name = "Modell";
                var armature = model.transform.Find("Armature");
                foreach (var r in model.GetComponentsInChildren<SkinnedMeshRenderer>())
                {
                    var n = r.sharedMaterial ? r.sharedMaterial.name : "";
                    var main = n.StartsWith("MI_Superhero") ? body : n == "MI_Eyes" ? eyes : hair;
                    r.sharedMaterials = n == "MI_Eyes" ? new[] { main } : new[] { main, outline };
                    r.shadowCastingMode = ShadowCastingMode.On;
                    r.updateWhenOffscreen = true;
                }
                foreach (var style in new[] { h.hair, h.beard ? "beard" : null })
                {
                    if (style == null) continue;
                    var hairSource = AssetDatabase.LoadAssetAtPath<GameObject>($"{Root}/Models/hair_{style}.glb");
                    var copy = (GameObject)Object.Instantiate(hairSource);
                    foreach (var smr in copy.GetComponentsInChildren<SkinnedMeshRenderer>())
                    {
                        Rebind(smr, armature);
                        smr.transform.SetParent(armature, false);
                        smr.sharedMaterials = new[] { hair, outline };
                        smr.updateWhenOffscreen = true;
                    }
                    Object.DestroyImmediate(copy);
                }
                // The clips of anims.glb address the bones as "Node-0/root/…" (its unnamed armature node):
                // an identity "Node-0" level under the body's Armature lets them play unchanged.
                var node = new GameObject("Node-0").transform;
                node.SetParent(armature, false);
                armature.Find("root").SetParent(node, false);
                var animator = armature.gameObject.AddComponent<Animator>();
                animator.runtimeAnimatorController = controller;
                animator.applyRootMotion = false;
                animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
                // Standing height of the parcours capsule (1.6 m); the source models are 1.92 m tall.
                var bounds = model.GetComponentsInChildren<SkinnedMeshRenderer>().OrderByDescending(r => r.bounds.size.y).First().bounds;
                float scale = 1.6f / Mathf.Max(0.5f, bounds.size.y);
                model.transform.localScale = Vector3.one * scale;
                var figure = root.AddComponent<Figure>();
                figure.animator = animator;
                figure.visual = visual;
                PrefabUtility.SaveAsPrefabAsset(root, $"{Res}/Figures/{h.id}.prefab");
                Object.DestroyImmediate(root);
            }
            AssetDatabase.SaveAssets();
            // Second pass: make sure every saved prefab references the (re)built controller.
            foreach (var h in Humans)
            {
                var path = $"{Res}/Figures/{h.id}.prefab";
                using var scope = new PrefabUtility.EditPrefabContentsScope(path);
                foreach (var a in scope.prefabContentsRoot.GetComponentsInChildren<Animator>()) a.runtimeAnimatorController = controller;
            }
            AssetDatabase.SaveAssets();
        }

        // ---- own figures: own skeleton, own clips, fixed colour palette ---------------------

        struct Own { public string id, file, hips, fight; public bool embeddedMaterials; }

        /// <summary>Own figures (docs/minigames/figuren-rigged.md), made by scripts/assets/build-own-figures.mjs;
        /// <c>fight</c>: their Super Schulterkampf clips (scripts/assets/build-fight-anims.mjs).</summary>
        static readonly Own[] Owns = { new Own { id = "rig_max", file = "max_hornhelm", hips = "Hips", fight = "max_fight" },
            new Own { id = "rig_sonnenschmied", file = "TheGoldenSchmidt_Sonnenschmied_Mobile", hips = "Hips", fight = "max_fight", embeddedMaterials = true } };

        /// <summary>
        /// Super Schulterkampf states (FightGame): state → clip of the base humans (anims.glb or
        /// fight_anims.glb), clip of an own figure (its fight file), speed. Only the fight plays them,
        /// so the other games keep their states (own figures still stand where their model has no clip).
        /// </summary>
        static readonly (string state, string human, string own, float speed)[] FightStates =
        {
            ("k_jab", "punch", "punch", 1.3f), ("k_cross", "cross", "cross", 1.4f), ("k_hook", "hook", "hook", 1f),
            ("k_aimUp", "aimUp", "aimUp", 1f), ("k_hammer", "hammer", "hammer", 1.3f), ("k_dash", "dash", "dash", 1.2f),
            ("k_slide", "slideStart", "slideStart", 1.2f), ("k_crouch", "crouch", "crouch", 1f),
            ("k_shield", "shield", "shield", 1f), ("k_break", "shieldBreak", "shieldBreak", 1f), ("k_dizzy", "dizzy", "dizzy", 1f),
            ("k_roll", "roll", "roll", 1.6f), ("k_ninjaStart", "ninjaStart", "ninjaStart", 1.5f), ("k_ninjaAir", "ninjaAir", "ninjaAir", 1f),
            ("k_ninjaLand", "ninjaLand", "ninjaLand", 1.5f), ("k_getUp", "getUp", "getUp", 1.4f),
            ("k_hit", "hit", "hit", 1f), ("k_hitLight", "hitLight", "hitLight", 1f), ("k_hitHead", "hitHead", "hitHead", 1f),
            ("k_climb", "climb", "climb", 1.3f), ("k_hang", "climb", "hang", 0f),
            ("k_pickUp", "pickUp", "pickUp", 2f), ("k_throw", "throw", "throw", 1.6f), ("k_drink", "drink", "drink", 1.4f),
            ("k_sword1", "sword1", "sword1", 1f), ("k_sword2", "sword2", "sword2", 1f), ("k_sword3", "sword3", "sword3", 1.4f),
            ("k_swordAttack", "swordAttack", "swordAttack", 1.6f), ("k_swordDash", "swordDash", "swordDash", 1.5f),
            ("k_swordIdle", "swordIdle", "swordIdle", 1f), ("k_swordBlock", "swordBlock", "swordBlock", 1f),
            ("k_pistolIdle", "pistolIdle", "pistolIdle", 1f), ("k_pistolShoot", "pistolShoot", "pistolShoot", 1.2f),
            ("k_pistolReload", "pistolReload", "pistolReload", 1.3f), ("k_spellShoot", "spellShoot", "spellShoot", 1f),
            ("k_cheer", "cheer", "cheer", 1f), ("k_dance", "dance", "dance", 1f)
        };

        /// <summary>Game state → clip of an own figure and its speed. Every other state the games play stands (idle clip).</summary>
        static readonly Dictionary<string, (string clip, float speed)> OwnStates = new Dictionary<string, (string, float)>
        {
            ["idle"] = ("idle", 1f), ["jog"] = ("run", 1f), ["sprint"] = ("run", 1.3f), ["air"] = ("air", 1f),
            ["jumpStart"] = ("jumpStart", 1f), ["land"] = ("land", 1f), ["jump"] = ("jump", 1f), ["punch"] = ("punch", 1f)
        };

        const string SunId = "rig_sonnenschmied";
        static readonly string[] SunActions = { "push", "dance", "dash", "hit", "cheer" };

        [MenuItem("GSG/4b Eigene Figuren")]
        public static void OwnFigures() => CreateOwnFigures(Owns);

        static void CreateOwnFigures(IEnumerable<Own> figures)
        {
            var outline = AssetDatabase.LoadAssetAtPath<Material>($"{Res}/Materials/Outline.mat");
            // The same state names as the shared figure controller (anims.glb plus "hang"), so Figure.Loop/Shot work unchanged.
            var states = Clips().Keys.Append("hang").Append("jump").Distinct().ToArray();
            foreach (var own in figures)
            {
                var glb = $"{Root}/Models/{own.file}.glb";
                var clips = AssetDatabase.LoadAllAssetsAtPath(glb).OfType<AnimationClip>().ToDictionary(c => c.name, c => c);
                bool sun = own.id == SunId;
                var required = OwnStates.Values.Select(v => v.clip).Distinct();
                if (sun) required = required.Concat(SunActions).Append("walk").Append("present");
                foreach (var need in required)
                    if (!clips.TryGetValue(need, out var motion) || motion.length <= 0)
                        throw new System.Exception($"{own.file}: Clip fehlt oder ist leer: {need}");

                var controllerPath = $"{Root}/Figures/Figur_{own.id}.controller";
                var controller = AssetDatabase.LoadAssetAtPath<AnimatorController>(controllerPath) ?? AnimatorController.CreateAnimatorControllerAtPath(controllerPath);
                var sm = controller.layers[0].stateMachine;
                foreach (var st in sm.states.ToArray()) sm.RemoveState(st.state);
                foreach (var name in states)
                {
                    var (clip, speed) = OwnStates.TryGetValue(name, out var m) ? m : ("idle", 1f);
                    if (sun && name == "jog") clip = "walk";
                    if (sun && SunActions.Contains(name)) clip = name;
                    var state = sm.AddState(name);
                    state.motion = clips[clip];
                    state.speed = speed;
                    if (name == "idle") sm.defaultState = state;
                }
                // Super Schulterkampf: the fight clips transferred onto the own skeleton (same node chain, same animator).
                var fightPath = $"{Root}/Models/{own.fight}.glb";
                var fight = own.fight == null ? new Dictionary<string, AnimationClip>()
                    : AssetDatabase.LoadAllAssetsAtPath(fightPath).OfType<AnimationClip>().ToDictionary(c => c.name, c => c);
                foreach (var (name, _, ownClip, speed) in FightStates)
                {
                    var state = sm.AddState(name);
                    // Keep the fight timings. Only the celebrations use the figure's own choreography.
                    var source = sun && (name == "k_cheer" || name == "k_dance") ? clips : fight;
                    state.motion = source.TryGetValue(ownClip, out var f) ? f : clips["idle"];
                    state.speed = source.ContainsKey(ownClip) ? speed : 1f;
                }
                SetCombatStates(controller, own.fight);

                // Palette: exact colours per UV island, no blending between neighbouring swatches.
                Material look = null;
                if (!own.embeddedMaterials)
                {
                    var palettePath = $"{Root}/Models/tex/{own.file}.png";
                    var importer = (TextureImporter)AssetImporter.GetAtPath(palettePath);
                    importer.filterMode = FilterMode.Point;
                    importer.mipmapEnabled = false;
                    importer.sRGBTexture = true;
                    importer.wrapMode = TextureWrapMode.Clamp;
                    importer.textureCompression = TextureImporterCompression.Uncompressed;
                    importer.SaveAndReimport();
                    look = Toon($"Figur_{own.id}", Color.white, 0f, 0, null, 1f, 0.18f);
                    look.SetTexture("_BaseMap", AssetDatabase.LoadAssetAtPath<Texture2D>(palettePath));
                }

                var root = new GameObject(own.id);
                var visual = new GameObject("Visual").transform;
                visual.SetParent(root.transform, false);
                var model = (GameObject)Object.Instantiate(AssetDatabase.LoadAssetAtPath<GameObject>(glb), visual);
                model.name = "Modell";
                foreach (var r in model.GetComponentsInChildren<SkinnedMeshRenderer>())
                {
                    if (!own.embeddedMaterials) r.sharedMaterials = new[] { look, outline };
                    else if (r.sharedMaterials.All(m => m && m.renderQueue < 3000)) r.sharedMaterials = r.sharedMaterials.Append(outline).ToArray();
                    // What lies inside the head or on it would only draw the same shadow twice.
                    r.shadowCastingMode = r.name is "Eyes" or "Teeth" or "Glasses" or "Frame" ? ShadowCastingMode.Off : ShadowCastingMode.On;
                    r.updateWhenOffscreen = true;
                }
                // The clips address the bones from a node of the file: the animator sits where their hip path resolves.
                var hipPath = AnimationUtility.GetCurveBindings(clips["idle"]).Select(b => b.path).First(p => p == own.hips || p.EndsWith("/" + own.hips));
                var holder = model.GetComponentsInChildren<Transform>(true).FirstOrDefault(t => t.Find(hipPath))
                    ?? throw new System.Exception($"{own.file}: kein Knoten für {hipPath}");
                var animator = holder.GetComponent<Animator>() ?? holder.gameObject.AddComponent<Animator>();
                animator.runtimeAnimatorController = controller;
                animator.applyRootMotion = false;
                animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
                // Height and footing from the idle pose (the rest pose is a T-pose), the whole figure
                // (horns included) as tall as the base humans, as in the app.
                clips["idle"].SampleAnimation(holder.gameObject, 0f);
                float low = float.MaxValue, high = float.MinValue;
                foreach (var r in model.GetComponentsInChildren<SkinnedMeshRenderer>())
                {
                    var baked = new Mesh();
                    r.BakeMesh(baked, true);
                    foreach (var v in baked.vertices) { float y = r.transform.TransformPoint(v).y; low = Mathf.Min(low, y); high = Mathf.Max(high, y); }
                    Object.DestroyImmediate(baked);
                }
                float scale = 1.6f / Mathf.Max(0.5f, high - low);
                model.transform.localScale = Vector3.one * scale;
                model.transform.localPosition = Vector3.down * (low * scale);
                var figure = root.AddComponent<Figure>();
                figure.animator = animator;
                figure.visual = visual;
                Debug.Log($"[GSG] {own.id}: Animator auf {holder.name}, Hüftpfad {hipPath}, Stand {low:0.000}…{high:0.000} → 1,6 m, {states.Length} Zustände");
                PrefabUtility.SaveAsPrefabAsset(root, $"{Res}/Figures/{own.id}.prefab", out bool saved);
                Object.DestroyImmediate(root);
                if (!saved) throw new System.Exception($"Prefab konnte nicht gespeichert werden: {own.id}");
            }
            AssetDatabase.SaveAssets();
        }

        // Add the combat library in place so the existing controllers and prefabs keep their IDs.
        static void SetCombatStates(AnimatorController controller, string file)
        {
            var sm = controller.layers[0].stateMachine;
            var clips = AssetDatabase.LoadAllAssetsAtPath($"{Root}/Models/{file}.glb").OfType<AnimationClip>().ToDictionary(c => c.name);
            var states = sm.states.ToDictionary(s => s.state.name, s => s.state);
            foreach (var clip in CombatClips.All.Values) Bind(clip.State, clip.id, clip.ms);
            // Sampled CC0 clips must keep their original length. Older controllers can still
            // reference an obsolete sub-asset after a GLB reimport, so explicitly rebind them.
            var catalog = JsonUtility.FromJson<Fight.FightMotion.Catalog>(Resources.Load<TextAsset>("GSG/FightMotion").text);
            var motions = catalog.Bind(CombatClips.All);
            var baseClips = file == "fight_anims" ? Clips() : clips;
            // Fire moves of the Flammenteufel and what they do to the other one: only in the fight pack of the own figures.
            var fire = new[] { "gasThrow", "fireBall", "fireLeap", "fireHook", "fireStar", "kissStrike", "gassed", "kissVictim" };
            bool burns = file != "fight_anims";
            foreach (var m in catalog.items.Where(m => burns || !fire.Contains(m.clip)).GroupBy(m => m.clip).Select(group => group.First()))
                Bind(m.State, m.clip, m.frames * 1000f / 30f, m.clip is "climb" or "slideStart" ? baseClips : clips);
            Bind("k_slide", "slideStart", 25 * 1000f / 30f, baseClips);
            Bind("k_ninjaStart", "ninjaStart", 29 * 1000f / 30f);
            foreach (var id in new[] { "pistolIdle", "swordIdle", "spellIdle", "hitHead", "ninjaAir" })
                Bind("k_" + id, id);
            if (burns) foreach (var id in fire) Bind("k_" + id, id);
            var duel = Kombat.KombatMotion.Bind(CombatClips.All);
            foreach (var name in motions.Values.Where(m => burns || !fire.Contains(m.clip)).Select(m => m.State).Concat(duel.Values.SelectMany(seq => seq.Select(m => m.State))))
                if (!states.TryGetValue(name, out var state) || !state.motion)
                    throw new System.InvalidOperationException($"{controller.name}: Kampfzustand fehlt: {name}");
            EditorUtility.SetDirty(controller);

            void Bind(string name, string id, float ms = 0, Dictionary<string, AnimationClip> source = null)
            {
                if (!states.TryGetValue(name, out var state)) states[name] = state = sm.AddState(name);
                if (!(source ?? clips).TryGetValue(id, out var motion) || motion.length <= 0 ||
                    (ms > 0 && Mathf.Abs(motion.length * 1000f - ms) > 2f))
                    throw new System.Exception($"{controller.name}: {name} erwartet {id} ({ms} ms)");
                state.motion = motion;
                state.speed = 1f;
                EditorUtility.SetDirty(state);
            }
        }

        // A clip name alone is insufficient. glTFast binds transforms by full path from the animator.
        internal static void ValidateCombatRig(string id)
        {
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>($"{Res}/Figures/{id}.prefab");
            var animator = prefab.GetComponent<Figure>().animator;
            var controller = (AnimatorController)animator.runtimeAnimatorController;
            var states = controller.layers[0].stateMachine.states.Select(s => s.state)
                .Where(s => s.name.StartsWith("k_") && s.name != "k_hang");
            foreach (var state in states)
            {
                if (!(state.motion is AnimationClip clip) || clip.length <= 0)
                    throw new System.InvalidOperationException($"{id}: {state.name} hat keinen Clip.");
                var paths = AnimationUtility.GetCurveBindings(clip).Where(b => b.type == typeof(Transform))
                    .Select(b => b.path).Where(path => path.Length > 0).Distinct().ToArray();
                if (paths.Length == 0) throw new System.InvalidOperationException($"{id}: {state.name} hat keine Knochen.");
                foreach (string path in paths)
                    if (!animator.transform.Find(path)) throw new System.InvalidOperationException($"{id}: {state.name} findet {path} nicht.");
            }
            Debug.Log($"[GSG] {id}: {states.Count()} Kampfzustände mit gültigen Knochenpfaden.");
        }

        // Batch entry point. Regenerate the Sonnenschmied and update combat on all rigs.
        public static void BuildWebGL()
        {
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.WebGL || EditorApplication.isCompiling)
                throw new System.InvalidOperationException("WebGL als aktives Ziel und fertig kompilierte Skripte erforderlich.");
            var scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
            var required = new[] { StartScene, ParcoursScene, LavaScene, RollScene }.Concat(MatchScenes.Select(GameScene));
            if (scenes.FirstOrDefault() != StartScene || required.Except(scenes).Any() || scenes.Any(path => !File.Exists(path)))
                throw new System.InvalidOperationException("Build-Szenen unvollständig oder Startszene nicht an erster Stelle.");

            foreach (var file in new[] { "anims", "fight_anims", "max_fight" }) LeanClips.Ensure($"{Root}/Models/{file}.glb");
            var sun = Owns.Single(own => own.id == SunId);
            CreateOwnFigures(new[] { sun });
            SetCombatStates(AssetDatabase.LoadAssetAtPath<AnimatorController>($"{Root}/Figures/Figur.controller"), "fight_anims");
            foreach (var own in Owns.Where(o => o.id != SunId))
                SetCombatStates(AssetDatabase.LoadAssetAtPath<AnimatorController>($"{Root}/Figures/Figur_{own.id}.controller"), own.fight);
            AssetDatabase.SaveAssets();
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>($"{Res}/Figures/{SunId}.prefab");
            var figure = prefab ? prefab.GetComponent<Figure>() : null;
            if (!figure || !figure.animator || !figure.visual || !Figure.Known(SunId)
                || !(figure.animator.runtimeAnimatorController is AnimatorController controller))
                throw new System.InvalidOperationException($"{SunId}: Prefab oder Animator fehlt.");
            var states = controller.layers[0].stateMachine.states.ToDictionary(s => s.state.name, s => s.state.motion);
            foreach (var name in SunActions.Append("jog").Append("punch").Append("k_cheer").Append("k_dance"))
            {
                string clip = name == "jog" ? "walk" : name.StartsWith("k_") ? name.Substring(2) : name;
                if (!states.TryGetValue(name, out var motion) || !motion || motion.name != clip
                    || AssetDatabase.GetAssetPath(motion) != $"{Root}/Models/{sun.file}.glb")
                    throw new System.InvalidOperationException($"{SunId}: Zustand {name} erwartet {clip} aus {sun.file}.");
            }
            var skins = prefab.GetComponentsInChildren<SkinnedMeshRenderer>(true);
            if (skins.Length == 0 || skins.Any(s => !s.sharedMesh || s.sharedMaterials.Any(m => !m)))
                throw new System.InvalidOperationException($"{SunId}: Mesh oder Material fehlt.");

            foreach (string id in new[] { "rig_malik", "rig_max", SunId }) ValidateCombatRig(id);
            SetWebGLCodeOptimization("DiskSizeLTO");
            var report = BuildPipeline.BuildPlayer(scenes, "Builds/spiele", BuildTarget.WebGL, BuildOptions.None);
            if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded)
                throw new System.Exception($"WebGL: {report.summary.result}, {report.summary.totalErrors} Fehler.");
            Debug.Log($"[GSG] WebGL fertig: {scenes.Length} Szenen mit {SunId} in Builds/spiele.");
        }

        static void Rebind(SkinnedMeshRenderer smr, Transform armature)
        {
            var map = armature.GetComponentsInChildren<Transform>().GroupBy(t => t.name).ToDictionary(g => g.Key, g => g.First());
            smr.bones = smr.bones.Select(b => b && map.TryGetValue(b.name, out var t) ? t : b).ToArray();
            if (smr.rootBone && map.TryGetValue(smr.rootBone.name, out var root)) smr.rootBone = root;
        }

        /// <summary>The clips imported by glTFast from anims.glb (sub-assets, nothing duplicated into the project).</summary>
        static Dictionary<string, AnimationClip> Clips() =>
            AssetDatabase.LoadAllAssetsAtPath($"{Root}/Models/anims.glb").OfType<AnimationClip>().ToDictionary(c => c.name, c => c);

        static AnimatorController Controller(Dictionary<string, AnimationClip> clips)
        {
            var path = $"{Root}/Figures/Figur.controller";
            var controller = AssetDatabase.LoadAssetAtPath<AnimatorController>(path) ?? AnimatorController.CreateAnimatorControllerAtPath(path);
            var sm = controller.layers[0].stateMachine;
            foreach (var s in sm.states.ToArray()) sm.RemoveState(s.state);
            foreach (var (name, clip) in clips)
            {
                var state = sm.AddState(name);
                state.motion = clip;
                if (name == "idle") sm.defaultState = state;
            }
            // Hanging: the first frame of the climb clip held still.
            if (clips.TryGetValue("climb", out var climb))
            {
                var hang = sm.AddState("hang");
                hang.motion = climb;
                hang.speed = 0f;
            }
            // Super Schulterkampf: its own "k_…" states on the clips of anims.glb and fight_anims.glb.
            var fight = AssetDatabase.LoadAllAssetsAtPath($"{Root}/Models/fight_anims.glb").OfType<AnimationClip>().ToDictionary(c => c.name, c => c);
            foreach (var (name, human, _, speed) in FightStates)
            {
                var clip = fight.TryGetValue(human, out var f) ? f : clips.TryGetValue(human, out var b) ? b : throw new System.Exception($"Kampfclip fehlt: {human}");
                var state = sm.AddState(name);
                state.motion = clip;
                state.speed = speed;
            }
            SetCombatStates(controller, "fight_anims");
            AssetDatabase.SaveAssets();
            return controller;
        }

        // ---- project settings --------------------------------------------------------------

        [MenuItem("GSG/5 Projekt & WebGL")]
        public static void Project()
        {
            PlayerSettings.companyName = "GoldenSchmidtGames";
            PlayerSettings.productName = "GSG Unity-Test";
            PlayerSettings.runInBackground = true;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Gzip;
            PlayerSettings.WebGL.decompressionFallback = true;
            PlayerSettings.WebGL.nameFilesAsHashes = true;
            PlayerSettings.WebGL.dataCaching = true;
            PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.None;
            PlayerSettings.WebGL.template = "PROJECT:GSG";
            PlayerSettings.WebGL.showDiagnostics = false;
            PlayerSettings.SetIl2CppCodeGeneration(UnityEditor.Build.NamedBuildTarget.WebGL, UnityEditor.Build.Il2CppCodeGeneration.OptimizeSize);
            // Load time on phones: smaller engine code, no splash screen (optional for Unity Personal since Unity 6).
            PlayerSettings.SetManagedStrippingLevel(UnityEditor.Build.NamedBuildTarget.WebGL, ManagedStrippingLevel.High);
            PlayerSettings.stripEngineCode = true;
            PlayerSettings.SplashScreen.show = false;
            PlayerSettings.SplashScreen.showUnityLogo = false;
            SetWebGLCodeOptimization("DiskSizeLTO");

            // Phone-sized quality tier for the web, with shadows and HDR for the toon bands and bloom.
            var names = QualitySettings.names;
            int mobile = System.Array.FindIndex(names, n => n.ToLowerInvariant().Contains("mobile"));
            if (mobile < 0) mobile = 0;
            QualitySettings.SetQualityLevel(mobile, true);
            foreach (var target in new[] { "WebGL", "Standalone", "Android", "iPhone" })
                SetDefaultQuality(target, mobile);
            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)
            {
                urp.supportsHDR = true;
                urp.shadowDistance = ShadowReach.Far; // each scene fits it to its camera
                urp.cascadeBorder = 0.1f;
                urp.shadowCascadeCount = 1;
                // GSG/Toon rounds the edges itself with four samples; the soft filter of the pipeline took nine and more.
                urp.mainLightShadowmapResolution = 1024;
                urp.renderScale = 1f;
                // FXAA (Frame) smooths the edges on every phone; multisampling on top only cost memory bandwidth.
                urp.msaaSampleCount = 1;
                EditorUtility.SetDirty(urp);
                SetPrivate(urp, "m_MainLightShadowsSupported", true);
                SetPrivate(urp, "m_SoftShadowsSupported", false);
                // One sun, no lamps, probes, cookies or lens flares in any game: without them the pipeline prepares less for every picture.
                SetPrivate(urp, "m_AdditionalLightsRenderingMode", 0);
                foreach (var unused in new[] { "m_ReflectionProbeBlending", "m_ReflectionProbeBoxProjection", "m_ReflectionProbeAtlas", "m_SupportsLightCookies", "m_SupportsLightLayers", "m_SupportDataDrivenLensFlare", "m_SupportScreenSpaceLensFlare", "m_MixedLightingSupported" })
                    SetPrivate(urp, unused, false);
            }
            // One shared WebGL build: the start scene (index 0) loads the game named in ?spiel=.
            EditorBuildSettings.scenes = new[] { StartScene, ParcoursScene, LavaScene, RollScene }.Concat(MatchScenes.Select(GameScene))
                .Where(File.Exists).Select(path => new EditorBuildSettingsScene(path, true)).ToArray();
            AssetDatabase.SaveAssets();
        }

        /// <summary>WebGL "Code Optimization" (UnityEditor.WebGL.UserBuildSettings), set by reflection: the type lives in the WebGL module.</summary>
        static void SetWebGLCodeOptimization(string value)
        {
            var settings = System.AppDomain.CurrentDomain.GetAssemblies().Select(a => a.GetType("UnityEditor.WebGL.UserBuildSettings")).FirstOrDefault(t => t != null);
            var property = settings?.GetProperty("codeOptimization", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static);
            if (property == null) { Debug.LogWarning("[GSG] WebGL-Codeoptimierung nicht gefunden."); return; }
            property.SetValue(null, System.Enum.Parse(property.PropertyType, value));
            Debug.Log("[GSG] WebGL-Codeoptimierung: " + property.GetValue(null));
        }

        static void SetPrivate(Object target, string field, bool value)
        {
            var so = new SerializedObject(target);
            var p = so.FindProperty(field);
            if (p != null) { p.boolValue = value; so.ApplyModifiedPropertiesWithoutUndo(); }
        }

        static void SetPrivate(Object target, string field, int value)
        {
            var so = new SerializedObject(target);
            var p = so.FindProperty(field);
            if (p != null) { p.intValue = value; so.ApplyModifiedPropertiesWithoutUndo(); }
        }

        static void SetDefaultQuality(string platform, int level)
        {
            var settings = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/QualitySettings.asset").FirstOrDefault();
            if (!settings) return;
            var so = new SerializedObject(settings);
            var defaults = so.FindProperty("m_PerPlatformDefaultQuality");
            if (defaults == null) return;
            for (int i = 0; i < defaults.arraySize; i++)
            {
                var e = defaults.GetArrayElementAtIndex(i);
                if (e.FindPropertyRelative("first").stringValue == platform) e.FindPropertyRelative("second").intValue = level;
            }
            so.ApplyModifiedPropertiesWithoutUndo();
        }

        // ---- scenes ------------------------------------------------------------------------

        static Material M(string n) => AssetDatabase.LoadAssetAtPath<Material>($"{Res}/Materials/{n}.mat");

        /// <summary>Camera with post-processing, warm key light, palette sky/ambient/fog and a global volume.</summary>
        static void Frame(string sky, Color key, float intensity, Vector3 euler, Color ambientSky, Color ambientEquator, Color ambientGround, Color fog, float fogStart, float fogEnd, float bloom, bool temple, string profileName = null, float exposure = 0f, float saturation = 10f)
        {
            var camGo = new GameObject("Main Camera") { tag = "MainCamera" };
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.Skybox;
            cam.fieldOfView = 55f; cam.nearClipPlane = 0.2f; cam.farClipPlane = 400f;
            camGo.AddComponent<AudioListener>();
            var data = camGo.AddComponent<UniversalAdditionalCameraData>();
            data.renderPostProcessing = true;
            data.antialiasing = AntialiasingMode.FastApproximateAntialiasing;
            camGo.transform.position = new Vector3(0f, 4f, -8f);

            var lightGo = new GameObject("Sonne");
            var light = lightGo.AddComponent<Light>();
            light.type = LightType.Directional;
            light.color = key; light.intensity = intensity;
            light.shadows = LightShadows.Soft; light.shadowStrength = 0.85f;
            lightGo.transform.rotation = Quaternion.Euler(euler);

            var look = new GameObject("Licht & Himmel").AddComponent<SceneLook>();
            look.sky = M(sky);
            look.ambientSky = ambientSky; look.ambientEquator = ambientEquator; look.ambientGround = ambientGround;
            look.fog = fog; look.fogStart = fogStart; look.fogEnd = fogEnd;
            look.Apply();

            var profilePath = $"{Root}/Scenes/{profileName ?? (temple ? "Tempel" : "Parcours")}-Volume.asset";
            AssetDatabase.DeleteAsset(profilePath);
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, profilePath);
            var tone = profile.Add<Tonemapping>(true); tone.mode.Override(TonemappingMode.Neutral);
            var b = profile.Add<Bloom>(true); b.intensity.Override(bloom); b.threshold.Override(1.05f);
            // The glow is soft anyway: starting at a quarter of the resolution saves the large blur steps. Every step
            // is twice as wide as from half the resolution; the lower scatter keeps the glow as tight as it was there.
            b.downscale.Override(BloomDownscaleMode.Quarter); b.scatter.Override(0.4f); b.maxIterations.Override(4);
            var v = profile.Add<Vignette>(true); v.intensity.Override(0.22f); v.color.Override(temple ? new Color(0.2f, 0.03f, 0.02f) : Palette.Night);
            var ca = profile.Add<ColorAdjustments>(true); ca.saturation.Override(saturation); ca.contrast.Override(6f); if (exposure != 0f) ca.postExposure.Override(exposure);
            foreach (var c in profile.components) AssetDatabase.AddObjectToAsset(c, profile);
            var volume = new GameObject("Nachbearbeitung").AddComponent<Volume>();
            volume.isGlobal = true; volume.sharedProfile = profile;
            EditorUtility.SetDirty(profile);
        }

        [MenuItem("GSG/6 Szene Parcours")]
        public static void BuildParcoursScene()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            Frame("Sky", Palette.Sun, 1.25f, new Vector3(42f, -35f, 0f), new Color(0.56f, 0.55f, 0.88f), new Color(0.8f, 0.64f, 0.74f), new Color(0.23f, 0.17f, 0.31f),
                new Color(0.62f, 0.45f, 0.66f), 80f, 260f, 0.4f, false);
            var level = new GameObject("Parcours").transform;
            var result = ParcoursLevel.Build(level);
            var game = new GameObject("Spiel").AddComponent<ParcoursGame>();
            game.checkpoints = result.checkpoints.ToArray();
            game.goo = result.goo.ToArray();
            game.start = result.start;
            game.stations = ParcoursLevel.Stations.Select(s => new ParcoursGame.Station { name = s.name, hint = s.hint }).ToArray();
            MarkStatic(level);
            EditorSceneManager.SaveScene(scene, ParcoursScene);
        }

        [MenuItem("GSG/7 Szene Floor is Lava")]
        public static void BuildLavaScene()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            Frame("TempleSky", new Color(1f, 0.86f, 0.7f), 1.1f, new Vector3(55f, -30f, 0f), new Color(0.55f, 0.3f, 0.32f), new Color(0.62f, 0.32f, 0.22f), new Color(0.75f, 0.22f, 0.06f),
                new Color(0.35f, 0.08f, 0.04f), 30f, 90f, 0.6f, true);
            var gameType = System.Type.GetType("GSG.Lava.LavaGame, GSG.Runtime");
            if (gameType != null) new GameObject("Spiel").AddComponent(gameType);
            EditorSceneManager.SaveScene(scene, LavaScene);
        }

        [MenuItem("GSG/8 Szene Roll It Up")]
        public static void BuildRollItUpScene()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            Frame("RollSky", new Color(1f, 0.93f, 0.82f), 1.2f, new Vector3(50f, -35f, 0f), new Color(0.62f, 0.64f, 0.95f), new Color(0.86f, 0.76f, 0.86f), new Color(0.32f, 0.3f, 0.4f),
                new Color(0.72f, 0.66f, 0.9f), 60f, 160f, 0.35f, false, "Bauschale");
            // The board itself is built at runtime from the app's board message (or the demo data in the editor).
            var gameType = System.Type.GetType("GSG.RollItUp.RollGame, GSG.Runtime");
            if (gameType != null) new GameObject("Spiel").AddComponent(gameType);
            EditorSceneManager.SaveScene(scene, RollScene);
        }

        [MenuItem("GSG/9 Startszene")]
        public static void BuildStartScene()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var camGo = new GameObject("Main Camera") { tag = "MainCamera" };
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = Palette.Night;
            camGo.AddComponent<AudioListener>();
            new GameObject("Spielwahl").AddComponent<GameSwitch>();
            EditorSceneManager.SaveScene(scene, StartScene);
        }

        [MenuItem("GSG/10 Szenen der Match-Spiele")]
        public static void BuildMatchScenes()
        {
            foreach (var name in MatchScenes) BuildMatchScene(name);
        }

        /// <summary>One match scene (e.g. after changing only that game).</summary>
        public static void BuildMatchScene(string name)
        {
            {
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                switch (name)
                {
                    case "SumoSmash":
                        Frame("Sky", Palette.Sun, 1.25f, new Vector3(45f, -40f, 0f), new Color(0.56f, 0.55f, 0.88f), new Color(0.8f, 0.64f, 0.74f), new Color(0.23f, 0.17f, 0.31f),
                            new Color(0.62f, 0.45f, 0.66f), 40f, 140f, 0.4f, false, "Sumo");
                        new GameObject("Spiel").AddComponent<GSG.Ring.RingGame>().bumper = false;
                        break;
                    case "BumperMayhem":
                        Frame("NightSky", new Color(0.85f, 0.8f, 1f), 1.05f, new Vector3(55f, -30f, 0f), new Color(0.45f, 0.42f, 0.85f), new Color(0.55f, 0.4f, 0.7f), new Color(0.2f, 0.12f, 0.3f),
                            new Color(0.12f, 0.08f, 0.3f), 30f, 90f, 0.9f, false, "Bumper");
                        new GameObject("Spiel").AddComponent<GSG.Ring.RingGame>().bumper = true;
                        break;
                    case "BombArena":
                        Frame("Sky", new Color(1f, 0.92f, 0.85f), 1.15f, new Vector3(60f, -25f, 0f), new Color(0.5f, 0.5f, 0.85f), new Color(0.72f, 0.6f, 0.75f), new Color(0.2f, 0.16f, 0.3f),
                            new Color(0.35f, 0.3f, 0.6f), 40f, 120f, 0.7f, false, "Bomben");
                        new GameObject("Spiel").AddComponent<GSG.Bombs.BombGame>();
                        break;
                    case "Schneeballschlacht":
                        Frame("RollSky", new Color(1f, 0.95f, 0.9f), 1.15f, new Vector3(40f, -50f, 0f), new Color(0.7f, 0.75f, 0.98f), new Color(0.86f, 0.86f, 0.96f), new Color(0.55f, 0.6f, 0.75f),
                            new Color(0.82f, 0.85f, 0.97f), 25f, 70f, 0.3f, false, "Schnee");
                        new GameObject("Spiel").AddComponent<GSG.Snow.SnowGame>();
                        break;
                    case "TowerTumble":
                    case "TowerSurvival":
                        Frame("Sky", Palette.Sun, 1.2f, new Vector3(35f, -30f, 0f), new Color(0.56f, 0.55f, 0.88f), new Color(0.8f, 0.64f, 0.74f), new Color(0.23f, 0.17f, 0.31f),
                            new Color(0.62f, 0.45f, 0.66f), 60f, 200f, 0.4f, false, "Turm");
                        new GameObject("Spiel").AddComponent<GSG.Tower.TowerGame>().survival = name == "TowerSurvival";
                        break;
                    case "Tuerenlotto":
                    case "Kreiselkurs":
                        var runType = System.Type.GetType("GSG.Parcours.RunGame, GSG.Runtime");
                        if (runType == null) return;
                        Frame("Sky", Palette.Sun, 1.25f, new Vector3(42f, -35f, 0f), new Color(0.56f, 0.55f, 0.88f), new Color(0.8f, 0.64f, 0.74f), new Color(0.23f, 0.17f, 0.31f),
                            new Color(0.62f, 0.45f, 0.66f), 80f, 260f, 0.4f, false, "Lauf");
                        var run = new GameObject("Spiel").AddComponent(runType);
                        runType.GetField("course").SetValue(run, name == "Tuerenlotto" ? "tuerenlotto" : "kreiselkurs");
                        break;
                    case "Standhaft":
                        Frame("Sky", Palette.Sun, 1.25f, new Vector3(42f, -35f, 0f), new Color(0.56f, 0.55f, 0.88f), new Color(0.8f, 0.64f, 0.74f), new Color(0.23f, 0.17f, 0.31f),
                            new Color(0.62f, 0.45f, 0.66f), 80f, 260f, 0.4f, false, "Lauf");
                        new GameObject("Spiel").AddComponent<StandhaftGame>();
                        break;
                    case "TankTrouble":
                        Frame("Sky", new Color(1f, 0.92f, 0.85f), 1.15f, new Vector3(60f, -25f, 0f), new Color(0.5f, 0.5f, 0.85f), new Color(0.72f, 0.6f, 0.75f), new Color(0.2f, 0.16f, 0.3f),
                            new Color(0.35f, 0.3f, 0.6f), 40f, 120f, 0.7f, false, "Bomben");
                        new GameObject("Spiel").AddComponent<GSG.Tanks.TankGame>();
                        break;
                    case "Schulterkampf":
                        Frame("Sky", Palette.Sun, 1.25f, new Vector3(40f, -32f, 0f), new Color(0.56f, 0.6f, 0.92f), new Color(0.8f, 0.7f, 0.8f), new Color(0.25f, 0.22f, 0.4f),
                            new Color(0.62f, 0.6f, 0.86f), 70f, 230f, 0.45f, false, "Schulterkampf");
                        new GameObject("Spiel").AddComponent<GSG.Fight.FightGame>();
                        break;
                    case "GoldenKombat":
                        // The gold forge: warm key light, ember-red ambience and fog, strong bloom for the molten gold.
                        Frame("TempleSky", new Color(1f, 0.88f, 0.72f), 1.15f, new Vector3(38f, -28f, 0f), new Color(0.5f, 0.36f, 0.52f), new Color(0.62f, 0.4f, 0.32f), new Color(0.3f, 0.14f, 0.1f),
                            new Color(0.2f, 0.08f, 0.1f), 30f, 90f, 0.7f, true, "GoldenKombat");
                        new GameObject("Spiel").AddComponent<GSG.Kombat.KombatGame>();
                        break;
                    case "KartAdventure":
                        Frame("SeaSky", new Color(1f, 0.95f, 0.84f), 1.45f, new Vector3(48f, -38f, 0f), new Color(0.6f, 0.68f, 0.98f), new Color(0.78f, 0.78f, 0.86f), new Color(0.34f, 0.36f, 0.42f),
                            new Color(0.62f, 0.86f, 0.99f), 130f, 520f, 0.4f, false, "KartAdventure", 0.28f, 24f);
                        new GameObject("Spiel").AddComponent<GSG.Racing.KartGame>();
                        break;
                    case "TrickyTracks":
                        // Low evening sun along the canyon: long shadows, orange haze in front of a violet sky.
                        Frame("DuskSky", new Color(1f, 0.82f, 0.62f), 1.35f, new Vector3(31f, 28f, 0f), new Color(0.56f, 0.46f, 0.86f), new Color(0.86f, 0.6f, 0.62f), new Color(0.42f, 0.2f, 0.28f),
                            new Color(0.95f, 0.6f, 0.5f), 130f, 560f, 0.65f, false, "TrickyTracks", 0.12f, 16f);
                        new GameObject("Spiel").AddComponent<GSG.Racing.TrickyGame>();
                        break;
                }
                EditorSceneManager.SaveScene(scene, GameScene(name));
            }
        }

        /// <summary>Static batching for everything that never moves (no rigid body or behaviour on it or above it).</summary>
        static void MarkStatic(Transform root)
        {
            foreach (var t in root.GetComponentsInChildren<Transform>(true))
            {
                if (t.GetComponentInParent<Rigidbody>() || t.GetComponentInParent<MonoBehaviour>()) continue;
                GameObjectUtility.SetStaticEditorFlags(t.gameObject, StaticEditorFlags.BatchingStatic | StaticEditorFlags.OccluderStatic | StaticEditorFlags.OccludeeStatic);
            }
        }
    }
}

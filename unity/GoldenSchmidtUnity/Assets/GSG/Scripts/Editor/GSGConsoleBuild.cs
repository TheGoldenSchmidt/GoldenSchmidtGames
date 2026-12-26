using System;
using System.IO;
using System.Linq;
using GSG.ConsoleEdition;
using GSG.Kombat;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace GSG.EditorTools
{
    // Batch only. Never change EditorBuildSettings or call the publishing entry point.
    public static class GSGConsoleBuild
    {
        static void CheckFallbackRejection()
        {
            var dummy = new GameObject("Console asset validation");
            try
            {
                dummy.AddComponent<Figure>().visual = dummy.transform;
                foreach (var asset in new[] { null, dummy })
                {
                    try { ConsoleAssets.Validate(ConsoleFlow.Max, asset); }
                    catch (InvalidOperationException) { continue; }
                    throw new InvalidOperationException("Ungültiges Prefab akzeptiert.");
                }
            }
            finally { UnityEngine.Object.DestroyImmediate(dummy); }
        }

        public static void Build()
        {
            var args = Environment.GetCommandLineArgs();
            string output = args[Array.IndexOf(args, "-gsgOutput") + 1];
            bool web = args.Contains("-gsgWebCheck");
            // The Linux player only serves the automatic test (ConsoleCheck) where no Windows PC is at hand.
            bool linux = args.Contains("-gsgLinuxCheck");
            var target = web ? BuildTarget.WebGL : linux ? BuildTarget.StandaloneLinux64 : BuildTarget.StandaloneWindows64;
            if (EditorUserBuildSettings.activeBuildTarget != target ||
                !BuildPipeline.IsBuildTargetSupported(BuildPipeline.GetBuildTargetGroup(target), target))
                throw new InvalidOperationException("Buildziel fehlt: " + target);

            CheckFallbackRejection();
            foreach (var id in new[] { ConsoleFlow.Max, ConsoleFlow.Sun })
            {
                string prefab = $"Assets/GSG/Resources/GSG/Figures/{id}.prefab";
                string controller = $"Assets/GSG/Figures/Figur_{id}.controller";
                var figure = ConsoleAssets.Validate(id, AssetDatabase.LoadAssetAtPath<GameObject>(prefab));
                var animator = AssetDatabase.LoadAssetAtPath<AnimatorController>(controller);
                if (!animator || figure.animator.runtimeAnimatorController != animator)
                    throw new InvalidOperationException($"{prefab}: Zuordnung zu {controller} fehlt.");
                var states = animator.layers[0].stateMachine.states.Select(s => s.state.name).ToHashSet();
                foreach (string state in KombatMotion.Bind(CombatClips.All).Values.SelectMany(a => a).Select(m => m.State)
                    .Concat(CombatClips.ByState.Keys).Concat(new[] { "idle", "jog", "air", "k_ninjaStart", "k_slide" }))
                    if (!states.Contains(state)) throw new InvalidOperationException($"{controller}: {state} fehlt.");
                GSGSetup.ValidateCombatRig(id);
            }

            var scenes = web ? EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray()
                : new[] { "Assets/GSG/Scenes/ConsoleStart.unity", "Assets/GSG/Scenes/GoldenKombat.unity",
                    "Assets/GSG/Scenes/KartAdventure.unity", "Assets/GSG/Scenes/TrickyTracks.unity" };
            // Title of the window. The project itself keeps its name.
            string name = PlayerSettings.productName;
            BuildSummary summary;
            try
            {
                if (!web) PlayerSettings.productName = "GSG Console";
                summary = BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                    target = target, scenes = scenes,
                    // Packed scenes and assets are read from the disk in a fraction of the time.
                    options = web ? BuildOptions.None : BuildOptions.CompressWithLz4HC,
                    locationPathName = Path.Combine(output, web ? "WebCheck" : linux ? "Player/GSGConsole.x86_64" : "Player/GSGConsole.exe")
                }).summary;
            }
            finally { PlayerSettings.productName = name; }
            if (summary.result != BuildResult.Succeeded || summary.totalErrors != 0 || summary.platform != target)
                throw new InvalidOperationException($"{target}: {summary.result}, {summary.totalErrors} Fehler.");
            File.WriteAllText(Path.Combine(output, "report.txt"), $"{Application.unityVersion} {target} {summary.result} {summary.totalSize}");
        }
    }
}

using System;
using System.Linq;
using GLTFast;
using GLTFast.Addons;
using GLTFast.Animations;
using GLTFast.Schema;
using Unity.Collections;
using Unity.Mathematics;
using UnityEditor;
using UnityEngine;

namespace GSG.EditorTools
{
    /// <summary>
    /// Stores the clips of glb files in a third of the space. glTFast leaves them as streamed curves at 60 frames, about
    /// 20 bytes for every key of every curve. Clips baked at 30 frames (anims, fight_anims, max_fight) fit a plain table of
    /// those frames, with the same poses between them. Unity still picks the smaller of both ways for every curve.
    /// Clips with free key times (Max, Sonnenschmied) stay as they are.
    /// </summary>
    [InitializeOnLoad]
    static class LeanClips
    {
        public const float Rate = 30;
        static LeanClips() => ImportAddonRegistry.RegisterImportAddon(new Addon());

        public static bool Lean(AnimationClip clip)
        {
            using var data = new SerializedObject(clip);
            return Mathf.Approximately(clip.frameRate, Rate) && !data.FindProperty("m_UseHighQualityCurve").boolValue;
        }

        /// <summary>Imports the file again if its clips come from before this step, and refuses clips that still do not fit.</summary>
        public static void Ensure(string path)
        {
            bool Done() => AssetDatabase.LoadAllAssetsAtPath(path).OfType<AnimationClip>().Count(c => !Lean(c)) <= 2; // advance and retreat have keys of their own
            if (Done()) return;
            AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceUpdate);
            if (!Done()) throw new InvalidOperationException($"{path}: Clips nicht sparsam gespeichert (LeanClips).");
        }

        sealed class Addon : ImportAddon<Instance> { }

        sealed class Instance : ImportAddonInstance, IAnimationProcessorFactory
        {
            public override bool SupportsGltfExtension(string extensionName) => false;
            public override void Inject(GltfImportBase gltfImport) => gltfImport.AddImportAddonInstance(this);
            public override void Inject(IInstantiator instantiator) { }
            public override void Dispose() { }
            public IAnimationProcessor CreateAnimationProcessor(int clipCount) => new Processor(clipCount);
        }

        /// <summary>glTFast's own processor (not public) with a look at the key times and a last step for the finished clips.</summary>
        sealed class Processor : IAnimationProcessor
        {
            readonly IAnimationProcessor inner;
            readonly bool[] free;

            public Processor(int count)
            {
                var type = typeof(GltfImport).Assembly.GetType("GLTFast.Animations.AnimationModuleProcessor", true);
                inner = (IAnimationProcessor)Activator.CreateInstance(type, count, false);
                free = new bool[count];
            }

            void Watch(int clip, NativeArray<float>.ReadOnly times, InterpolationType type)
            {
                if (free[clip]) return;
                if (type != InterpolationType.Linear) { free[clip] = true; return; }
                foreach (var time in times)
                    if (Mathf.Abs(time * Rate - Mathf.Round(time * Rate)) > .01f) { free[clip] = true; return; }
            }

            public void AddClip(int index, string name) => inner.AddClip(index, name);

            public void AddTranslationCurves(int clip, int node, INodeHierarchyInfo nodes, NativeArray<float>.ReadOnly times, NativeArray<float3>.ReadOnly values, InterpolationType type)
            { Watch(clip, times, type); inner.AddTranslationCurves(clip, node, nodes, times, values, type); }

            public void AddRotationCurves(int clip, int node, INodeHierarchyInfo nodes, NativeArray<float>.ReadOnly times, NativeArray<quaternion>.ReadOnly values, InterpolationType type)
            { Watch(clip, times, type); inner.AddRotationCurves(clip, node, nodes, times, values, type); }

            public void AddScaleCurves(int clip, int node, INodeHierarchyInfo nodes, NativeArray<float>.ReadOnly times, NativeArray<float3>.ReadOnly values, InterpolationType type)
            { Watch(clip, times, type); inner.AddScaleCurves(clip, node, nodes, times, values, type); }

            public void AddMorphTargetWeightCurves(int clip, int node, int mesh, string meshName, INodeHierarchyInfo nodes, NativeArray<float>.ReadOnly times, NativeArray<float>.ReadOnly values, InterpolationType type, string[] names = null)
            { Watch(clip, times, type); inner.AddMorphTargetWeightCurves(clip, node, mesh, meshName, nodes, times, values, type, names); }

            public IDataInstanceApplierFactory Complete()
            {
                var clips = (AnimationClip[])inner.GetType().GetProperty("AnimationClips").GetValue(inner);
                for (int i = 0; i < clips.Length; i++)
                {
                    if (free[i] || !clips[i]) continue;
                    clips[i].frameRate = Rate;
                    using var data = new SerializedObject(clips[i]);
                    data.FindProperty("m_UseHighQualityCurve").boolValue = false;
                    data.ApplyModifiedPropertiesWithoutUndo();
                }
                return inner.Complete();
            }

            public void Dispose() => inner.Dispose();
        }
    }
}

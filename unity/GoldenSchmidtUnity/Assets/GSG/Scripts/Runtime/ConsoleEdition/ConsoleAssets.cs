using System;
using System.Linq;
using UnityEngine;

namespace GSG.ConsoleEdition
{
    public static class ConsoleAssets
    {
        /// <summary>A loaded forge figure or a prefab of the build. On TV no stand-in may take its place.</summary>
        public static void Require(string id)
        {
            if (!LabFigures.Known(id)) { Validate(id, Resources.Load<GameObject>("GSG/Figures/" + id)); return; }
            GameObject loaded = null;
            LabFigures.Request(id, figure => loaded = figure); // at once: ConsoleStart waited for the file
            var animator = loaded ? loaded.GetComponentInChildren<Animator>(true) : null;
            var clips = loaded ? loaded.GetComponentInChildren<Animation>(true) : null;
            if (!Drawn(loaded) || !(animator ? animator.runtimeAnimatorController : clips && clips.GetClip("k_fightIdle")))
                throw new InvalidOperationException($"Figur, Kampfclips oder Modell fehlt: {id}. Das Paket vollständig neu entpacken.");
        }

        public static Figure Validate(string id, GameObject asset)
        {
            string path = "GSG/Figures/" + id;
            var figure = asset ? asset.GetComponent<Figure>() : null;
            if (!Figure.OwnIds.Contains(id) || !figure || !figure.visual || !figure.animator || !figure.animator.runtimeAnimatorController || !Drawn(asset))
                throw new InvalidOperationException($"Figur, Animator oder Modell fehlt: Assets/GSG/Resources/{path}.prefab");
            return figure;
        }

        static bool Drawn(GameObject asset)
        {
            var meshes = asset ? asset.GetComponentsInChildren<SkinnedMeshRenderer>(true) : new SkinnedMeshRenderer[0];
            return meshes.Length > 0 && meshes.All(m => m.sharedMesh && m.bones.Length > 0 && m.bones.All(b => b)
                && m.sharedMaterials.Length > 0 && m.sharedMaterials.All(mat => mat && mat.shader));
        }
    }
}

using System;
using System.Linq;
using UnityEngine;

namespace GSG.ConsoleEdition
{
    public static class ConsoleAssets
    {
        public static Figure Require(string id) => Validate(id, Resources.Load<GameObject>("GSG/Figures/" + id));

        public static Figure Validate(string id, GameObject asset)
        {
            string path = "GSG/Figures/" + id;
            var figure = asset ? asset.GetComponent<Figure>() : null;
            var meshes = figure ? figure.GetComponentsInChildren<SkinnedMeshRenderer>(true) : null;
            if (!Figure.OwnIds.Contains(id) || !figure || !figure.visual || !figure.animator || !figure.animator.runtimeAnimatorController ||
                meshes.Length == 0 || meshes.Any(m => !m.sharedMesh || m.bones.Length == 0 || m.bones.Any(b => !b)
                    || m.sharedMaterials.Length == 0 || m.sharedMaterials.Any(mat => !mat || !mat.shader)))
                throw new InvalidOperationException($"Figur, Animator oder Modell fehlt: Assets/GSG/Resources/{path}.prefab");
            return figure;
        }
    }
}

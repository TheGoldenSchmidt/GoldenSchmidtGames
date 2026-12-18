using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace GSG
{
    // One catalog for the two rigs. Rules own the active windows.
    [System.Serializable]
    public sealed class CombatClips
    {
        public CombatClip[] clips;
        static Dictionary<string, CombatClip> index, states;
        public static IReadOnlyDictionary<string, CombatClip> ByState => states ??= All.Values.ToDictionary(c => c.State);
        public static IReadOnlyDictionary<string, CombatClip> All => index ??= JsonUtility.FromJson<CombatClips>(
            Resources.Load<TextAsset>("GSG/CombatClips").text).clips.ToDictionary(c => c.id);
    }
}

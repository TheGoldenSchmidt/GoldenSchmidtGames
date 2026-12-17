using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace GSG
{
    // The pilot and the original web library have different normalized contacts.
    // Only the simulation owns move duration and the active window.
    [System.Serializable]
    public sealed class CombatClips
    {
        [System.Serializable]
        public sealed class Clip
        {
            public string id;
            public float ms, peak, start;
            public string State => id == "punch" ? "k_jab" : id == "cheer" ? "k_victory" : "k_" + id;

            public float Phase(double age, double duration, double contact, bool hold = false)
            {
                if (contact <= 0) return Mathf.Clamp01((float)(age / duration));
                if (age <= contact) return Mathf.Lerp(start, peak, (float)(age / contact));
                return hold ? peak : Mathf.Lerp(peak, 1f, (float)((age - contact) / (duration - contact)));
            }
        }

        public Clip[] clips;
        static Dictionary<string, Clip> index;
        public static IReadOnlyDictionary<string, Clip> All => index ??= JsonUtility.FromJson<CombatClips>(
            Resources.Load<TextAsset>("GSG/CombatClips").text).clips.ToDictionary(c => c.id);
    }
}

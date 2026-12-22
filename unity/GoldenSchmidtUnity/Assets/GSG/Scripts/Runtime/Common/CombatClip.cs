using System;

namespace GSG
{
    /// <summary>Normalized poses in one source animation, independent of the duration of a move.</summary>
    [Serializable]
    public sealed class CombatClip
    {
        public string id;
        public float ms, peak, ground, start, linkIn, linkOut;
        /// <summary>Throws: the pose in which the hands let go, for thrower and thrown.</summary>
        public float release;
        /// <summary>The thrown one: distance in the grip (m), then its way per frame as pairs (forward, up) in metres.</summary>
        public float grip;
        public float[] path;
        public string State => id == "punch" ? "k_jab" : id == "cheer" ? "k_victory" : "k_" + id;

        /// <summary>Way of a thrown figure at a phase: towards the thrower and up.</summary>
        public (float forward, float up) Way(float phase)
        {
            if (path == null || path.Length < 2) return (0f, 0f);
            int last = path.Length / 2 - 1;
            float f = Math.Clamp(phase, 0f, 1f) * last;
            int i = Math.Min((int)f, Math.Max(0, last - 1)), j = Math.Min(i + 1, last);
            return (path[2 * i] + (path[2 * j] - path[2 * i]) * (f - i), path[2 * i + 1] + (path[2 * j + 1] - path[2 * i + 1]) * (f - i));
        }

        internal static float Between(float a, float b, double t) => a + (b - a) * (float)Math.Clamp(t, 0, 1);
    }
}

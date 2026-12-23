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
        /// <summary>
        /// Clips for two (throws, "Nägel mit Köpfen"): the other one's distance (m), then the way per frame as pairs
        /// (towards the other one, up) in metres.
        /// </summary>
        public float grip;
        public float[] path;
        /// <summary>The winner's blows in the scene and the moment the head is caught (ms).</summary>
        public float[] blows;
        public float caught;
        public string State => id == "punch" ? "k_jab" : id == "cheer" ? "k_victory" : "k_" + id;

        /// <summary>Way of a figure in a clip for two at a phase: towards the other one and up.</summary>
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

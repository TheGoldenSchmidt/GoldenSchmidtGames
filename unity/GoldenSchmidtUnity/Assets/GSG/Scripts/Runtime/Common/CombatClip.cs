using System;

namespace GSG
{
    /// <summary>Normalized poses in one source animation, independent of the duration of a move.</summary>
    [Serializable]
    public sealed class CombatClip
    {
        public string id;
        public float ms, peak, ground, start, linkIn, linkOut;
        public string State => id == "punch" ? "k_jab" : id == "cheer" ? "k_victory" : "k_" + id;

        internal static float Between(float a, float b, double t) => a + (b - a) * (float)Math.Clamp(t, 0, 1);
    }
}

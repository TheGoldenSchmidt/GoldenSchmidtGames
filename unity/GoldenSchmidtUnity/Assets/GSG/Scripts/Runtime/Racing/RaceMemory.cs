using UnityEngine;

namespace GSG.Racing
{
    /// <summary>Remembers the chosen track between two visits.</summary>
    public static class RaceMemory
    {
        static string Key(RaceChoice c) => c.kart ? "gsg.kart." : "gsg.tricky.";
        static readonly System.Collections.Generic.HashSet<RaceChoice> known = new();

        public static RaceChoice Load(RaceChoice c)
        {
            if (!known.Add(c)) return c;
            c.Dial(PlayerPrefs.GetInt(Key(c) + "nummer", Random.Range(1, TrackGenerator.Numbers)));
            c.Select(Mathf.Clamp(PlayerPrefs.GetInt(Key(c) + "strecke", 0), 0, c.Fixed));
            return c;
        }

        public static void Save(RaceChoice c)
        {
            PlayerPrefs.SetInt(Key(c) + "strecke", c.Index); PlayerPrefs.SetInt(Key(c) + "nummer", c.Number);
            PlayerPrefs.Save();
        }
    }
}

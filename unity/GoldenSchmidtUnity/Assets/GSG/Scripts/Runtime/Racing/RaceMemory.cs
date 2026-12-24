using UnityEngine;

namespace GSG.Racing
{
    /// <summary>Remembers the chosen track between two visits.</summary>
    public static class RaceMemory
    {
        static string Key(RaceChoice c) => c.kart ? "gsg.kart." : "gsg.tricky.";
        static readonly System.Collections.Generic.HashSet<RaceChoice> known = new();

        public static int Luck() => Random.Range(1, int.MaxValue);

        public static RaceChoice Load(RaceChoice c)
        {
            if (!known.Add(c)) return c;
            c.Dial(PlayerPrefs.GetInt(Key(c) + "nummer", Random.Range(1, TrackGenerator.Numbers)));
            // Remembered by name: the list of hand-made tracks may have grown since the last visit.
            var names = c.kart ? RaceTracks.KartNames : RaceTracks.TrickyNames; int last = System.Array.IndexOf(names, PlayerPrefs.GetString(Key(c) + "name", names[0]));
            c.Select(last < 0 ? c.Fixed : last);
            c.Want(Mathf.Clamp(PlayerPrefs.GetInt(Key(c) + "laenge", -1), -1, 2), Luck());
            c.SetCup(PlayerPrefs.GetInt(Key(c) + "cup", 0) == 1, PlayerPrefs.GetInt(Key(c) + "rennen", RaceCup.Sizes[0]), Luck());
            return c;
        }

        public static void Save(RaceChoice c)
        {
            PlayerPrefs.SetString(Key(c) + "name", c.Random ? "" : c.Name); PlayerPrefs.SetInt(Key(c) + "nummer", c.Number); PlayerPrefs.SetInt(Key(c) + "laenge", c.Size);
            PlayerPrefs.SetInt(Key(c) + "cup", c.Cup ? 1 : 0); PlayerPrefs.SetInt(Key(c) + "rennen", c.Races);
            PlayerPrefs.Save();
        }
    }
}

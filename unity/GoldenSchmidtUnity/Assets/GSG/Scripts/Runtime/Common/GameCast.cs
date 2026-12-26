using System;

namespace GSG
{
    /// <summary>The figures of the games, as in the app (shared/characters.ts CHARACTERS). Without Unity types: the tests outside the editor use it too.</summary>
    public static class GameCast
    {
        public const string Max = "rig_max", Sun = "rig_sonnenschmied", Mili = "lab_mili";
        /// <summary>In the order of the choice.</summary>
        public static readonly (string id, string name)[] Figures =
        {
            (Sun, "TheGoldenSchmidt"), ("lab_schmidt_forge", "TheGoldenSchmidt (neu)"), (Max, "Wikinger Max"), ("lab_max_forge", "Wikinger Max (neu)"),
            ("lab_goldie_forge", "MC Goldie"), ("lab_lil_forge", "Lil Schmidt"), ("lab_kroesus", "Krösus"), (Mili, "The Hot Mili")
        };
        /// <summary>For bots, those that lie in the build first. The Hot Mili only plays when a person makes that choice.</summary>
        public static readonly string[] Bots = { Max, Sun, "lab_goldie_forge", "lab_kroesus", "lab_lil_forge", "lab_max_forge", "lab_schmidt_forge" };
        public static bool Has(string id) => Array.Exists(Figures, f => f.id == id);
        public static string NameOf(string id) => Array.Find(Figures, f => f.id == id).name ?? "Bot";
        /// <summary>A figure for each bot, first those nobody plays.</summary>
        public static string[] For(int bots, params string[] taken)
        {
            var free = Array.FindAll(Bots, id => Array.IndexOf(taken, id) < 0);
            var result = new string[bots];
            for (int i = 0; i < bots; i++) result[i] = free[i % free.Length];
            return result;
        }
    }
}

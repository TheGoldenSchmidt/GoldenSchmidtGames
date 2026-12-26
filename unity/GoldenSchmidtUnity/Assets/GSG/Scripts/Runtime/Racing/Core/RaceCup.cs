using System;
using System.Collections.Generic;

namespace GSG.Racing
{
    /// <summary>
    /// A Grand Prix: several tracks in a row and points after every race. The phone alone, the console and the
    /// room online use the same points (shared/race.ts keeps them for the room).
    /// </summary>
    public sealed class RaceCup
    {
        /// <summary>Points from the first place to the last.</summary>
        public static readonly int[] Points = { 10, 7, 5, 3, 2, 1 };
        /// <summary>How many races a Grand Prix can have.</summary>
        public static readonly int[] Sizes = { 3, 5 };

        /// <summary>One track of the cup: hand-made (index) or random (index = number of hand-made ones).</summary>
        public readonly struct Stop
        {
            public readonly int index, number;
            public Stop(int index, int number) { this.index = index; this.number = number; }
        }

        public readonly bool kart;
        public readonly List<Stop> stops = new();
        /// <summary>The race that runs or comes next, 0 = first.</summary>
        public int race;
        /// <summary>Points by seat, and what the last race brought.</summary>
        public readonly int[] total = new int[6], last = new int[6];
        /// <summary>GoldenSchmidts Tricky Tracks: time and medal of every run so far.</summary>
        public readonly List<(string track, float time, int medal)> runs = new();
        bool scored;

        RaceCup(bool kart) { this.kart = kart; }

        public static int FixedOf(bool kart) => (kart ? RaceTracks.KartSizes : RaceTracks.TrickySizes).Length;

        /// <summary>Two of three tracks are hand-made ones of the wanted length as far as there are enough, the others random. No track twice.</summary>
        public static RaceCup Draw(bool kart, int races, int size, uint seed)
        {
            var cup = new RaceCup(kart); var r = new RaceRandom(seed * 2654435761u + 5u); for (int i = 0; i < 4; i++) r.Next();
            var sizes = kart ? RaceTracks.KartSizes : RaceTracks.TrickySizes; var pool = new List<int>();
            for (int i = 0; i < sizes.Length; i++) if (size < 0 || (int)sizes[i] == size) pool.Add(i);
            Shuffle(pool, r);
            int made = Math.Min(pool.Count, races - races / 3); var (from, to) = TrackGenerator.Range(size);
            for (int i = 0; i < made; i++) cup.stops.Add(new Stop(pool[i], 0));
            while (cup.stops.Count < races) { int n = r.Range(from, to); if (!cup.stops.Exists(s => s.index == sizes.Length && s.number == n)) cup.stops.Add(new Stop(sizes.Length, n)); }
            Shuffle(cup.stops, r);
            return cup;
        }

        static void Shuffle<T>(List<T> list, RaceRandom r) { for (int i = list.Count - 1; i > 0; i--) { int j = r.Range(0, i + 1); (list[i], list[j]) = (list[j], list[i]); } }

        public bool Random(int i) => stops[i].index >= FixedOf(kart);
        public string Name(int i) => Random(i) ? TrackGenerator.Name(kart, stops[i].number) : (kart ? RaceTracks.KartNames : RaceTracks.TrickyNames)[stops[i].index];
        public RaceLength Size(int i) => Random(i) ? TrackGenerator.SizeOf(stops[i].number) : (kart ? RaceTracks.KartSizes : RaceTracks.TrickySizes)[stops[i].index];
        public bool Last => race >= stops.Count - 1;

        /// <summary>Points for one race: the seats from first to last place. Counts once per race.</summary>
        public void Score(IReadOnlyList<int> order)
        {
            if (scored) return;
            scored = true; Array.Clear(last, 0, last.Length);
            for (int i = 0; i < order.Count && i < Points.Length; i++) { last[order[i]] = Points[i]; total[order[i]] += Points[i]; }
        }

        /// <summary>GoldenSchmidts Tricky Tracks alone: a medal is worth one to four points.</summary>
        public void Score(string track, float time, int medal)
        {
            if (scored) return;
            scored = true; runs.Add((track, time, medal)); last[0] = medal; total[0] += medal;
        }

        /// <summary>Seats by points; on a tie the better one of the last race stands first.</summary>
        public List<int> Order(int seats)
        {
            var all = new List<int>(); for (int i = 0; i < seats; i++) all.Add(i);
            all.Sort((a, b) => total[a] != total[b] ? total[b] - total[a] : last[a] != last[b] ? last[b] - last[a] : a - b);
            return all;
        }

        public void Next() { race++; scored = false; }
    }
}

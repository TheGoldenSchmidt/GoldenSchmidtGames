using System;
using System.Collections.Generic;

namespace GSG.Racing
{
    /// <summary>
    /// Versus in GoldenSchmidts Tricky Tracks: one track, one car on the road, a tank for about four laps each. The worst time
    /// always drives, until it is no longer the worst or its tank is empty; whoever is on a lap then may finish it.
    /// The phone passed around and the console compute with this class, the room online with the same rules in
    /// shared/race.ts (both read scripts/race-versus-cases.json in their tests).
    /// </summary>
    public sealed class TrickyDuel
    {
        /// <summary>Laps a full tank lasts.</summary>
        public const int FuelLaps = 4;
        public const int MostPlayers = 4;
        /// <summary>Seconds of a decent lap and of a full tank.</summary>
        public float lap, tank;
        /// <summary>Best time of each seat (0 = none) and seconds left in its tank.</summary>
        public readonly float[] best, fuel;
        /// <summary>Seats from the best time to the worst; those without a time stand at the end.</summary>
        public readonly List<int> rank = new();
        /// <summary>Seat that drives, −1 = decided.</summary>
        public int turn;

        /// <param name="first">Seat that starts; the others follow in their order.</param>
        public TrickyDuel(int players, float lap, int first = 0)
        {
            this.lap = lap; tank = lap * FuelLaps;
            best = new float[players]; fuel = new float[players];
            for (int i = 0; i < players; i++) fuel[i] = tank;
            for (int i = players - 1; i >= 0; i--) rank.Add((first + i) % players);
            turn = Next();
        }

        public bool Empty => turn >= 0 && fuel[turn] <= 0f;
        public void Burn(float dt) { if (turn >= 0) fuel[turn] = Math.Max(0f, fuel[turn] - dt); }

        /// <summary>The tank is empty and this lap cannot become a better time any more.</summary>
        public bool Hopeless(float time) => Empty && time >= (best[turn] > 0f ? best[turn] : 3f * lap);

        /// <summary>A lap is over: its time, or 0 when it was given up with an empty tank. True for a new best time of the seat.</summary>
        public bool Finish(float time)
        {
            int seat = turn; bool better = time > 0f && (best[seat] <= 0f || time < best[seat]);
            if (better)
            {
                best[seat] = time; rank.Remove(seat);
                int at = rank.FindIndex(r => best[r] <= 0f || best[r] > time);
                rank.Insert(at < 0 ? rank.Count : at, seat);
            }
            turn = Next();
            return better;
        }

        /// <summary>The worst time with fuel left. If only the best time still has some, nobody can beat it any more.</summary>
        int Next()
        {
            for (int i = rank.Count - 1; i >= 0; i--) if (fuel[rank[i]] > 0f) return i == 0 && best[rank[i]] > 0f ? -1 : rank[i];
            return -1;
        }

        /// <summary>The next better seat than this one, −1 = it leads. While there is no time ahead, nobody has to be beaten.</summary>
        public int Ahead(int seat) { int i = rank.IndexOf(seat) - 1; return i >= 0 && best[rank[i]] > 0f ? rank[i] : -1; }
    }
}

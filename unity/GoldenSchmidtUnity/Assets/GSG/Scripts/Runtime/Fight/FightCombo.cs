namespace GSG.Fight
{
    /// <summary>Confirmed hits by the local fighter. Separate streak per victim so a single
    /// explosion across five players is never a five-hit combo. Time is simulation time in ms.</summary>
    public sealed class FightCombo
    {
        readonly (int count, double at)[] streaks;
        readonly string player;

        public FightCombo(int seats, string player)
        {
            streaks = new (int, double)[seats];
            this.player = player;
        }

        public void Observe(string kind, int target, bool mine, string by, double at)
        {
            if (target < 0 || player == null) return;
            bool damage = kind == "hit" || kind == "bighit";
            if (!damage && kind != "block" && kind != "break" && kind != "lost" && kind != "out") return;
            if (mine)
            {
                if (kind != "block") System.Array.Clear(streaks, 0, streaks.Length);
                return;
            }
            ref var last = ref streaks[target];
            if (!damage || by != player) { last = default; return; }
            if (last.count > 0 && at <= last.at) return;
            last = (at - last.at <= 550 ? last.count + 1 : 1, at);
        }

        public int Visible(double now)
        {
            int best = 0;
            foreach (var hit in streaks)
                if (hit.count >= 2 && now >= hit.at && now - hit.at <= 750)
                    best = System.Math.Max(best, hit.count);
            return best;
        }
    }
}

using System;
using System.Collections.Generic;
using System.Linq;

namespace GSG.Fight
{
    /// <summary>FightMotion.json. Melee contacts are derived from FightSim, projectile releases from Shots.
    /// first/contact/last are source frame indices (30 Hz) for excerpts from the existing weapon library.</summary>
    [Serializable]
    public sealed class FightMotion
    {
        public string act, clip, shot;
        public bool hold;
        public int first, contact, last, frames;
        /// <summary>Phase at which the move leaves a clip of the pilot (0: plays to its end); the pose then holds in the air.</summary>
        public float end;

        [Serializable]
        public sealed class Catalog
        {
            public FightMotion[] moves, items;
            public Dictionary<string, FightMotion> Bind(IReadOnlyDictionary<string, CombatClip> clips)
            {
                var result = moves.Concat(items).ToDictionary(m => m.act);
                foreach (var m in result.Values) m.Bind(clips);
                foreach (var (act, def) in FightSim.Moves)
                    if (def.hits != null && !result.ContainsKey(act)) throw new InvalidOperationException("Kontakt fehlt: " + act);
                return result;
            }
        }

        public string State { get; private set; }
        public double Duration { get; private set; }
        public double ContactMs { get; private set; }
        public float Peak { get; private set; }
        public float Entry { get; private set; }
        public float Exit { get; private set; }
        public float Start { get; private set; }
        public float End { get; private set; }
        // Even a late first frame must reach full extension on time.
        public double BlendAt(double age) => ContactMs < 0 ? 55 : Math.Clamp((ContactMs - age) * .6, 0, 55);

        void Bind(IReadOnlyDictionary<string, CombatClip> clips)
        {
            var def = FightSim.Moves[act];
            Duration = def.ms;
            var hit = def.hits?[0];
            ContactMs = hit != null ? hold || hit.from == 0 ? hit.from : (hit.from + hit.to) / 2
                : !string.IsNullOrEmpty(shot) ? FightSim.Shots[shot].at
                : act == "parry" ? 80 : act == "drink" ? 800 : act == "pickup" ? 85 : -1;
            // A buffered combo can leave as early as chainFrom, before the window midpoint.
            if (def.chain != null) ContactMs = Math.Min(ContactMs, def.chainFrom);
            if (clips.TryGetValue(clip, out var source))
            {
                State = source.State;
                Start = 0;
                End = end > 0 ? end : 1;
                Peak = source.peak;
                Entry = source.linkIn;
                Exit = Math.Min(End, source.linkOut > 0 ? source.linkOut : 1);
            }
            else
            {
                State = "k_" + clip;
                if (first < 0 || first > last || last > frames || (frames > 0 && first == last) ||
                    (ContactMs >= 0 && (frames == 0 || first >= contact || contact >= last)))
                    throw new InvalidOperationException("Ungültige Quellbilder: " + act);
                Entry = Start = frames == 0 ? 0 : (float)first / frames;
                Peak = frames == 0 ? 0 : (float)contact / frames;
                Exit = End = frames == 0 ? 1 : (float)last / frames;
                if (act == "sword2") Entry = 2f / frames;
                if (act == "sword1" || act == "sword2") Exit = 10f / frames;
            }
            if (hit != null && (ContactMs < hit.from || ContactMs > hit.to || Peak < Start || Peak > End ||
                ContactMs > 0 && Peak == Start))
                throw new InvalidOperationException("Ungültiger Kontakt: " + act);
        }

        public bool Follows(string previous, double previousAge)
        {
            if (previous == "charge") return act == "superPunch";
            if (string.IsNullOrEmpty(previous) || !FightSim.Moves.TryGetValue(previous, out var def)) return false;
            return previousAge >= def.chainFrom && previousAge < def.ms &&
                (def.chain == act || def.finishSide == act || def.finishUp == act || def.finishDown == act);
        }

        public float Phase(double age, bool linked)
        {
            float from = linked ? Entry : Start;
            if (ContactMs < 0) return CombatClip.Between(from, End, age / Duration);
            if (ContactMs > 0 && age < ContactMs) return CombatClip.Between(from, Peak, age / ContactMs);
            if (hold) return Peak;
            // Show the follow-through before the long return to guard. A chain may interrupt at any time.
            double since = age - ContactMs, recovery = Duration - ContactMs;
            if (FightSim.Moves[act].chain == null) return CombatClip.Between(Peak, End, since / recovery);
            double follow = Math.Min(85, recovery * .45);
            return since < follow ? CombatClip.Between(Peak, Exit, since / follow)
                : CombatClip.Between(Exit, End, (since - follow) / (recovery - follow));
        }
    }
}

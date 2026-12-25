using System.Collections.Generic;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>What both racing games share around the race: the chosen track, the Grand Prix and the way back to the choice.</summary>
    public abstract partial class RaceGame : MatchGame
    {
        protected abstract RaceChoice Choice { get; }
        [System.NonSerialized] public RaceTrack track;
        /// <summary>The next scene starts at once: the track was chosen on the title card just now.</summary>
        static bool go;
        TrackCard card;

        /// <summary>The Grand Prix that runs, or null.</summary>
        protected RaceCup Cup => !Online && Choice.Running ? Choice.Plan : null;
        /// <summary>„Rennen 2 von 3“ for headings.</summary>
        protected string CupLine => $"Grand Prix · Rennen {Cup.race + 1} von {Cup.stops.Count}";

        protected void LoadTrack() { if (Online) JoinTrack(); else track = RaceMemory.Load(Choice).Current; }

        protected override bool SkipTitle { get { bool now = go; go = false; return now; } }
        protected override void OnTitle(VisualElement title) => card = new TrackCard(hud, title, Choice);

        protected override bool Ready()
        {
            if (card.Busy) return false;
            RaceMemory.Save(Choice);
            Choice.Begin();
            if (Choice.Versus > 0) { AskCrew(); return false; }
            if (Fits) return true;
            Rematch();
            return false;
        }

        /// <summary>The scene was built for what is chosen now.</summary>
        protected virtual bool Fits => Choice.Current == track;

        /// <summary>Versus on one phone: the rules in short and how many take turns.</summary>
        void AskCrew()
        {
            VisualElement ask = null;
            var buttons = new List<(string, Hud.Tone, System.Action)>();
            for (int n = 2; n <= TrickyDuel.MostPlayers; n++) { int people = n; buttons.Add(($"Zu {new[] { "zweit", "dritt", "viert" }[n - 2]}", Hud.Tone.Gold, () => { Choice.SetVersus(people); Rematch(); })); }
            buttons.Add(("Zurück", Hud.Tone.Stone, () => hud.Close(ask)));
            ask = hud.Panel(null, "Versus", $"Ihr gebt das Handy weiter. Jeder Tank reicht für etwa {TrickyDuel.FuelLaps} Runden, Neustarts kosten nur die gefahrene Zeit. Es fährt immer die schlechteste Zeit, bis sie jemanden überholt oder ihr Tank leer ist. Die laufende Runde zählt dann noch.", buttons);
        }

        /// <summary>The same track once more from the beginning, without the title card.</summary>
        protected void Rematch() { go = true; base.Restart(); }

        /// <summary>Back to the title card with its choice of tracks; a Grand Prix ends here.</summary>
        protected void OtherTrack() { Choice.End(RaceMemory.Luck()); base.Restart(); }

        /// <summary>The next track of the Grand Prix.</summary>
        protected void NextRace() { Choice.Next(); Rematch(); }

        protected override string RestartLabel => Cup != null ? "Grand Prix beenden" : base.RestartLabel;

        /// <summary>Buttons under the standings of a Grand Prix.</summary>
        protected List<(string, Hud.Tone, System.Action)> CupButtons() => Cup.Last
            ? new() { ("Neuer Grand Prix", Hud.Tone.Gold, OtherTrack) }
            : new() { ("Beenden", Hud.Tone.Stone, OtherTrack), ("Nächstes Rennen", Hud.Tone.Gold, NextRace) };
    }
}

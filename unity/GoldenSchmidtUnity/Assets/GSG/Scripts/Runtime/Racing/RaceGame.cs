using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>What both racing games share around the race: the chosen track and the way back to the choice.</summary>
    public abstract class RaceGame : MatchGame
    {
        protected abstract RaceChoice Choice { get; }
        [System.NonSerialized] public RaceTrack track;
        /// <summary>The next scene starts at once: the track was chosen on the title card just now.</summary>
        static bool go;
        TrackCard card;

        protected void LoadTrack() { track = RaceMemory.Load(Choice).Current; }

        protected override bool SkipTitle { get { bool now = go; go = false; return now; } }
        protected override void OnTitle(VisualElement title) => card = new TrackCard(hud, title, Choice);

        protected override bool Ready()
        {
            if (card.Busy) return false;
            RaceMemory.Save(Choice);
            if (Choice.Current == track) return true;
            go = true;
            base.Restart();
            return false;
        }

        /// <summary>Back to the title card with its choice of tracks.</summary>
        protected void OtherTrack() => base.Restart();
    }
}

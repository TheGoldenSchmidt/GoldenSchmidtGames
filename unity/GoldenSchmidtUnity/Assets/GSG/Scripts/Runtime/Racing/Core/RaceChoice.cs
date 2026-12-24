namespace GSG.Racing
{
    /// <summary>
    /// The track each game is set to: one of the hand-made ones or a random one with its number. Lives longer than
    /// a scene, and a random track stays built until another number is chosen.
    /// </summary>
    public sealed class RaceChoice
    {
        public static readonly RaceChoice Tricky = new(false), Kart = new(true);
        public readonly bool kart;
        /// <summary>0 … Fixed − 1 = hand-made, Fixed = random.</summary>
        public int Index { get; private set; }
        public int Number { get; private set; } = 1;
        readonly RaceTrack[] made;
        TrackGenerator.Result dice; int diceOf = -1;

        RaceChoice(bool kart) { this.kart = kart; made = new RaceTrack[Fixed]; }

        public int Fixed => kart ? RaceTracks.Kart.Length : RaceTracks.Tricky.Length;
        public int Count => Fixed + 1;
        public bool Random => Index == Fixed;
        public string Name => NameOf(Index);
        public string NameOf(int index) => index < Fixed ? (kart ? RaceTracks.KartNames : RaceTracks.TrickyNames)[index] : TrackGenerator.Name(kart, Number);

        public void Select(int index) => Index = ((index % Count) + Count) % Count;
        public void Dial(int number) => Number = ((number % TrackGenerator.Numbers) + TrackGenerator.Numbers) % TrackGenerator.Numbers;

        /// <summary>The track of a card; a random one is built the first time.</summary>
        public RaceTrack Track(int index)
        {
            if (index < Fixed) return made[index] ??= (kart ? RaceTracks.Kart : RaceTracks.Tricky)[index]();
            if (diceOf != Number) { dice = kart ? TrackGenerator.Kart(Number) : TrackGenerator.Tricky(Number); diceOf = Number; }
            return dice.track;
        }
        public RaceTrack Current => Track(Index);
        public bool Ready => !Random || Built;
        /// <summary>The random track with the current number is there; building it takes a moment.</summary>
        public bool Built => diceOf == Number;
        /// <summary>The test driver's lap on the chosen track (Tricky Tracks).</summary>
        public TrickyRun Pace() => TrickyDriver.Lap(Current);
    }
}

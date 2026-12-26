namespace GSG.Racing
{
    /// <summary>
    /// What each game is set to: a hand-made track, a random one with its number, or a Grand Prix over several
    /// tracks; all of them on wish only of one length. Lives longer than a scene, and a random track stays built
    /// until another number is chosen.
    /// </summary>
    public sealed class RaceChoice
    {
        public static readonly RaceChoice Tricky = new(false), Kart = new(true);
        /// <summary>Names of the lengths on screen, the first one stands for every length (<see cref="Size"/> −1).</summary>
        public static readonly string[] SizeNames = { "Alle", "Kurz", "Mittel", "Lang" };
        public readonly bool kart;
        /// <summary>0 … Fixed − 1 = hand-made, Fixed = random.</summary>
        public int Index { get; private set; }
        public int Number { get; private set; } = 1;
        /// <summary>Only tracks of this <see cref="RaceLength"/>, −1 = every length.</summary>
        public int Size { get; private set; } = -1;
        /// <summary>A Grand Prix instead of a single race, with this many races.</summary>
        public bool Cup { get; private set; }
        public int Races { get; private set; } = RaceCup.Sizes[0];
        /// <summary>GoldenSchmidts Tricky Tracks: this many people take turns on one device (<see cref="TrickyDuel"/>), 0 = no Versus.</summary>
        public int Versus { get; private set; }
        public void SetVersus(int people) { if (people > 0) SetCup(false, Races, (int)draw); Versus = people; }
        /// <summary>The drawn Grand Prix; it runs from <see cref="Begin"/> on.</summary>
        public RaceCup Plan { get; private set; }
        public bool Running { get; private set; }
        uint draw = 1;
        readonly RaceTrack[] made;
        TrackGenerator.Result dice; int diceOf = -1;
        int homeIndex, homeNumber;

        RaceChoice(bool kart) { this.kart = kart; made = new RaceTrack[Fixed]; }

        public int Fixed => kart ? RaceTracks.Kart.Length : RaceTracks.Tricky.Length;
        public int Count => Fixed + 1;
        public bool Random => Index == Fixed;
        public string Name => NameOf(Index);
        public string NameOf(int index) => index < Fixed ? (kart ? RaceTracks.KartNames : RaceTracks.TrickyNames)[index] : TrackGenerator.Name(kart, Number);
        public RaceLength SizeOf(int index) => index < Fixed ? (kart ? RaceTracks.KartSizes : RaceTracks.TrickySizes)[index] : TrackGenerator.SizeOf(Number);
        /// <summary>The track has the wanted length; the random one always has.</summary>
        public bool Shows(int index) => index == Fixed || Size < 0 || (int)SizeOf(index) == Size;

        public void Select(int index) => Index = ((index % Count) + Count) % Count;
        /// <summary>To the next track of the wanted length.</summary>
        public void Leaf(int by) { do Select(Index + by); while (!Shows(Index)); }

        /// <summary>A certain number; if it belongs to another length, that one is wanted now.</summary>
        public void Dial(int number)
        {
            Number = ((number % TrackGenerator.Numbers) + TrackGenerator.Numbers) % TrackGenerator.Numbers;
            if (Size >= 0) Size = (int)TrackGenerator.SizeOf(Number);
        }

        /// <summary>Any number of the wanted length; <paramref name="luck"/> is a big random number.</summary>
        public void Roll(int luck) { var (from, to) = TrackGenerator.Range(Size); Number = from + (luck & int.MaxValue) % (to - from); }

        public void Want(int size, int luck)
        {
            Size = size;
            if (!Shows(Index)) Leaf(1);
            if (size >= 0 && (int)TrackGenerator.SizeOf(Number) != size) Roll(luck);
            Redraw(luck);
        }

        // ---- Grand Prix --------------------------------------------------------------------------

        public void SetCup(bool on, int races, int luck) { Cup = on; Versus = 0; Races = System.Array.IndexOf(RaceCup.Sizes, races) < 0 ? RaceCup.Sizes[0] : races; Redraw(luck); }
        /// <summary>Other tracks for the Grand Prix.</summary>
        public void Redraw(int luck) { draw = (uint)luck; if (!Running) Plan = Cup ? RaceCup.Draw(kart, Races, Size, draw) : null; }

        /// <summary>Start of the drawn Grand Prix; the track chosen before comes back after it.</summary>
        public void Begin()
        {
            if (Running || !Cup) return;
            Plan = RaceCup.Draw(kart, Races, Size, draw);
            homeIndex = Index; homeNumber = Number; Running = true; Enter();
        }

        public void Next() { Plan.Next(); Enter(); }
        void Enter() { var stop = Plan.stops[Plan.race]; Index = stop.index; if (Plan.Random(Plan.race)) Number = stop.number; }

        /// <summary>The Grand Prix is over or given up.</summary>
        public void End(int luck)
        {
            if (!Running) return;
            Running = false; Index = homeIndex; Number = homeNumber; Redraw(luck);
        }

        /// <summary>The room online names the track; nothing of the own choice changes.</summary>
        public RaceTrack Named(int index, int number) => index < Fixed ? Track(index) : (kart ? TrackGenerator.Kart(number) : TrackGenerator.Tricky(number)).track;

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
    }
}

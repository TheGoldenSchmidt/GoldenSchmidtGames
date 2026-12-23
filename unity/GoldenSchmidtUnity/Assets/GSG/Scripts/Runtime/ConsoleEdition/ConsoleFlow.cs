using System;
using GSG.Kombat;
using GSG.Racing;

namespace GSG.ConsoleEdition
{
    public enum Page { Home, Games, Track, Mode, Join, Loading, Duel, Pause, Help, Confirm, Result, Missing, Error }
    public enum Request { None, Start, Games, Tracks, Quit }
    public enum Key { None, Left, Right, Up, Down, Cross, Circle, Square, Triangle, R1, R2, Options }

    /// <summary>What one controller asks of its vehicle. Restart and respawn stay set until the race has used them.</summary>
    public struct RacePad { public float steer; public bool gas, brake, drift, item, back, restart, respawn; }

    // Device ids are assigned by the Input System. No ordering or "current" controller.
    public sealed class ConsoleFlow
    {
        public const string Max = "rig_max", Sun = "rig_sonnenschmied";
        public static readonly (string title, string hint, string target)[] Games = {
            ("Golden Kombat", "Jetzt spielbar · 1–2 Spieler", "goldenkombat"),
            ("Kart Adventure", "Party-Kart mit Items · 1–2 Spieler", "kart"),
            ("Tricky Tracks", "Zeitfahren mit Drift · 1 Spieler", "trickytracks"),
            ("Super Schulterkampf", "Plattformkampf", null),
            ("Roll It Up", "Brettspiel für den Spieleabend", null)
        };
        public static readonly int Playable = Array.FindAll(Games, g => g.target != null).Length;
        /// <summary>Index into <see cref="Games"/> of the chosen game.</summary>
        public int Game { get; private set; }
        public string Target => Games[Game].target;
        public bool Racing => Target != "goldenkombat";
        public readonly RacePad[] Race = new RacePad[2];
        /// <summary>The tracks of the chosen racing game; the last card is the random one.</summary>
        public RaceChoice Tracks => Target == "kart" ? RaceChoice.Kart : RaceChoice.Tricky;
        /// <summary>Digit of the track number being dialled (0 = left), −1 = none.</summary>
        public int Digit { get; private set; } = -1;
        public const int Digits = 4;
        readonly Random dice = new Random();
        /// <summary>„Andere Strecke“: seats and mode stay as they are.</summary>
        bool same;
        public (string title, string text, (uint rgb, string name, string value)[] rows, string again) Outcome { get; private set; }
        /// <summary>A race is loaded; <see cref="raceDone"/> while its result is shown.</summary>
        bool raceOn, raceDone;
        public bool Running => Match != null || raceOn;
        bool Done => raceOn ? raceDone : Match.done;
        public Page Screen { get; private set; } = Page.Home;
        public int Focus { get; private set; }
        public bool Two { get; private set; }
        public bool Swap { get; private set; }
        public int Owner { get; private set; }
        public int HelpSide { get; private set; }
        public Request Pending { get; private set; }
        public KombatSim Match { get; private set; }
        public int BotSteps { get; private set; }
        public bool Frozen => Running && Screen != Page.Duel && Screen != Page.Result;
        public string Error { get; private set; }
        public string Question => confirm == Request.Quit ? "Spiel beenden?" :
            (Racing ? "Rennen " : "Duell ") + (confirm == Request.Start ? "neu starten?" : "verlassen?");
        readonly int[] devices = { -1, -1 };
        readonly int[] disconnected = { -1, -1 };
        readonly bool[] shadow = { false, true };
        readonly CombatKit.SideTap[] steps = { new(), new() };
        string[] rematch;
        Request confirm;
        Page previous;
        int previousFocus;
        public int Device(int seat) => devices[seat];
        public int Slot(int id) => id < 0 ? -1 : Array.IndexOf(devices, id);
        public string Label(int i) => i == 0 ? "P1" : Two ? "P2" : "BOT";
        public string FigureId(int i) => (i == 0) != Swap ? Max : Sun;
        public string Name(int i) => FigureId(i) == Max ? "Wikinger Max" : "TheGoldenSchmidt";
        public string Choice(int i) => Match.players[i].faction != "" ? Match.players[i].faction : shadow[i] ? "schatten" : "garde";
        public bool Human(int i) => i == 0 || Two;
        public int Missing => devices[0] < 0 ? 0 : Two && devices[1] < 0 ? 1 : -1;
        public static void Validate(string first, string second, Action<string> require)
        {
            if (!(first == Max && second == Sun || first == Sun && second == Max))
                throw new InvalidOperationException($"Figurenpaar ungültig: {first}, {second}");
            require(first);
            require(second);
        }

        void Show(Page page, int focus = 0) { Screen = page; Focus = focus; }

        void Load(Request action)
        {
            if (action == Request.Games)
            {
                devices[1] = -1;
                disconnected[0] = disconnected[1] = -1;
                Two = false;
                rematch = null; same = false;
            }
            else if (action == Request.Tracks) same = true;
            else if (action == Request.Quit) { Pending = action; return; }
            Match = null;
            raceOn = raceDone = false;
            Array.Clear(Race, 0, 2);
            Pending = action;
            Show(Page.Loading);
        }

        public Request TakeRequest() { var result = Pending; Pending = Request.None; return result; }
        public void AtMenu() => Show(Error != null ? Page.Error : same ? Page.Track : Page.Games, Error != null ? 0 : same ? Tracks.Index : Game);
        public void Fail(string message) { Error = message; Load(Request.Games); }

        public void Attach(KombatSim sim)
        {
            Match = sim;
            BotSteps = 0;
            shadow[0] = false; shadow[1] = true;
            if (rematch != null)
                for (int i = 0; i < 2; i++) Pick(i, rematch[i]);
            rematch = null;
            Owner = 0;
            Show(Missing < 0 ? Page.Duel : Page.Missing);
        }

        /// <summary>The race scene is ready.</summary>
        public void AttachRace()
        {
            raceOn = true; raceDone = false;
            Owner = 0;
            Show(Missing < 0 ? Page.Duel : Page.Missing);
        }

        public void RaceResult(string title, string text, (uint, string, string)[] rows, string again)
        {
            Outcome = (title, text, rows, again);
            raceDone = true;
            Result();
        }

        public void HoldRace(int i, RacePad pad)
        {
            if (i < 0 || !raceOn || !Human(i)) return;
            bool drive = Screen == Page.Duel;
            pad.restart = drive && Race[i].restart; pad.respawn = drive && Race[i].respawn;
            Race[i] = drive ? pad : new RacePad { restart = Race[i].restart };
        }

        public void Result() { Owner = 0; Show(Page.Result); }

        void Pick(int i, string faction) =>
            Match.Press(i, "n", faction == "garde" ? KombatSim.CmdGarde : KombatSim.CmdSchatten);

        void Again()
        {
            // Tricky Tracks restarts within the running scene; everything else is built anew.
            if (raceOn && Target == "trickytracks") { raceDone = false; Array.Clear(Race, 0, 2); Race[0].restart = true; Show(Page.Duel); return; }
            if (!Racing && Match.players[0].faction != "" && Match.players[1].faction != "")
                rematch = new[] { Match.players[0].faction, Match.players[1].faction };
            Load(Request.Start);
        }

        public void StepBot()
        {
            if (!Two && Match != null && Screen == Page.Duel)
            {
                Match.ApplyBot(1, Match.Bot(1));
                BotSteps++;
            }
        }

        public void Hold(int i, KombatInput input)
        {
            if (i < 0 || Match == null || Screen != Page.Duel || !Human(i)) return;
            input.hb = true;
            Match.inputs[i] = Active(i) ? input : new KombatInput { hb = true };
        }

        /// <summary>The held stick of one frame; two quick taps to one side are a step.</summary>
        public void Hold(int i, KombatInput input, double now)
        {
            Hold(i, input);
            if (i < 0 || steps[i].Track(input.x, input.y, now) == 0) return;
            if (Screen == Page.Duel && Human(i) && Match.phase == "fight") Match.Press(i, "n", KombatSim.CmdDash);
        }

        bool Active(int i) => Match.phase == "fight" ||
            (Match.phase == "finish" && Match.phaseAt >= 0 && Match.winner == Match.players[i].id);

        void Pause(int i)
        {
            Owner = i;
            Array.Clear(Race, 0, 2);
            for (int seat = 0; seat < 2 && Match != null; seat++)
            {
                Match.inputs[seat] = default;
                Match.players[seat].queue.Clear();
            }
            Show(Missing < 0 ? Page.Pause : Page.Missing);
        }

        public void LostFocus() { if (Screen == Page.Duel) Pause(0); }

        public void Disconnect(int device)
        {
            int i = Slot(device);
            if (i < 0) return;
            disconnected[i] = device;
            devices[i] = -1;
            if (Running) Pause(i);
            else if (Screen != Page.Loading && i == 0) Show(Page.Home);
        }

        /// <summary>Up and down turn one digit of the track number, left and right choose it.</summary>
        void Dial(Key key, int delta)
        {
            if (key == Key.Left) Digit = Math.Max(0, Digit - 1);
            else if (key == Key.Right) Digit = Math.Min(Digits - 1, Digit + 1);
            else if (delta != 0)
            {
                int unit = 1;
                for (int i = Digit; i < Digits - 1; i++) unit *= 10;
                int now = Tracks.Number / unit % 10;
                Tracks.Dial(Tracks.Number + ((now - delta + 10) % 10 - now) * unit);
            }
            else if (key == Key.Square) Tracks.Dial(dice.Next(1, TrackGenerator.Numbers));
            else Digit = -1;
        }

        void Ask(Request action)
        {
            previous = Screen; previousFocus = Focus; confirm = action;
            Show(Page.Confirm);
        }

        public void Press(int device, Key key, KombatInput input = default)
        {
            if (Screen == Page.Loading || Pending != Request.None || device < 0) return;
            int i = Slot(device);
            bool ok = key == Key.Cross, back = key == Key.Circle;
            bool horizontal = key == Key.Left || key == Key.Right;
            int delta = key == Key.Down ? 1 : key == Key.Up ? -1 : 0;
            if (Screen == Page.Missing)
            {
                if (back && i >= 0) { Owner = i; Ask(Request.Games); }
                else if (ok && i < 0)
                {
                    int former = Array.IndexOf(disconnected, device);
                    int seat = former >= 0 && devices[former] < 0 ? former : Missing;
                    devices[seat] = device;
                    disconnected[seat] = -1;
                    if (Missing < 0)
                    {
                        // The rejoining player confirms resume even after a cancelled exit by the other seat.
                        Owner = Done ? 0 : seat;
                        Show(Done ? Page.Result : Page.Pause);
                    }
                }
                return;
            }
            if (Screen == Page.Home && devices[0] < 0 && ok) { devices[0] = device; i = 0; }
            if (Screen == Page.Games && devices[0] < 0 && ok) { devices[0] = device; return; }
            if (Screen == Page.Join && ok && i < 0) { devices[1] = device; Load(Request.Start); return; }
            if (i < 0) return;
            if (Screen == Page.Duel)
            {
                if (key == Key.Options) { Pause(i); return; }
                if (raceOn)
                {
                    if (key == Key.Triangle) Race[i].restart = true;
                    if (back) Race[i].respawn = true;
                    return;
                }
                if (Match.phase == "select")
                {
                    if (back && i == 0) { Pause(i); Ask(Request.Games); return; }
                    if (Match.players[i].faction != "") return;
                    if (horizontal) shadow[i] = !shadow[i];
                    if (ok) Pick(i, Choice(i));
                }
                else if (Active(i))
                {
                    Hold(i, input);
                    if (key == Key.Square || PadMap.Command(key) != null) steps[i].Clear();
                    if (key == Key.Square) Match.Press(i, "a");
                    else if (PadMap.Command(key) is int cmd) Match.Press(i, "n", cmd);
                }
                return;
            }
            if (i != (Screen is Page.Pause or Page.Help or Page.Confirm ? Owner : 0)) return;
            void Move(int count) => Focus = (Focus + count + delta) % count;
            switch (Screen)
            {
                case Page.Home:
                    Move(2);
                    if (back || ok && Focus == 1) { Owner = 0; Ask(Request.Quit); }
                    else if (ok) Show(Page.Games);
                    break;
                case Page.Games:
                    if (horizontal) delta = key == Key.Right ? 1 : -1;
                    Move(Playable);
                    if (back) { Show(Page.Home); break; }
                    if (!ok) break;
                    Game = Focus;
                    if (Racing) Show(Page.Track, Tracks.Index);
                    else Show(Page.Mode, Two ? 1 : 0);
                    break;
                case Page.Track:
                    if (Digit >= 0) { Dial(key, delta); break; }
                    if (horizontal) delta = key == Key.Right ? 1 : -1;
                    Move(Tracks.Count); Tracks.Select(Focus);
                    if (key == Key.Square) { Focus = Tracks.Fixed; Tracks.Select(Focus); Tracks.Dial(dice.Next(1, TrackGenerator.Numbers)); }
                    else if (key == Key.Triangle) { Focus = Tracks.Fixed; Tracks.Select(Focus); Digit = Digits - 1; }
                    else if (back) { same = false; devices[1] = -1; Two = false; Show(Page.Games, Game); }
                    else if (ok && Target == "trickytracks") { Two = false; Load(Request.Start); }
                    else if (ok && same && Missing < 0) Load(Request.Start);
                    else if (ok) Show(Page.Mode, Two ? 1 : 0);
                    break;
                case Page.Mode:
                    Move(2); Two = Focus == 1;
                    if (horizontal) Swap = !Swap;
                    if (back) { if (Racing) Show(Page.Track, Tracks.Index); else Show(Page.Games, Game); }
                    else if (ok && Two) Show(Page.Join);
                    else if (ok) Load(Request.Start);
                    break;
                case Page.Join:
                    if (back) Show(Page.Mode, 1);
                    break;
                case Page.Pause:
                    Move(Racing ? 5 : 4);
                    if (back || key == Key.Options || ok && Focus == 0) Show(Page.Duel);
                    else if (ok && Focus == 1) { HelpSide = Owner; Show(Page.Help); }
                    else if (ok) Ask(Focus == 2 ? Request.Start : Racing && Focus == 3 ? Request.Tracks : Request.Games);
                    break;
                case Page.Help:
                    if (horizontal) HelpSide = 1 - HelpSide;
                    if (back || ok || key == Key.Options) Show(Page.Pause, 1);
                    break;
                case Page.Confirm:
                    Move(2);
                    if (back || ok && Focus == 0) Show(previous, previousFocus);
                    else if (ok && confirm == Request.Start) Again();
                    else if (ok) Load(confirm);
                    break;
                case Page.Result:
                    Move(3);
                    if (back || ok && Focus == 2) Load(Request.Games);
                    else if (ok && Focus == 0) Again();
                    else if (ok && raceOn) Load(Request.Tracks);
                    else if (ok) Load(Request.Start);
                    break;
                case Page.Error:
                    if (back || ok) { Error = null; Show(Page.Games, Game); }
                    break;
            }
        }
    }
}

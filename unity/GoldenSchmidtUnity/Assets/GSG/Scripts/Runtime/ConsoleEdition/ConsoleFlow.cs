using System;
using GSG.Kombat;
using GSG.Racing;

namespace GSG.ConsoleEdition
{
    public enum Page { Home, Games, Track, Mode, Join, Figures, Loading, Duel, Pause, Help, Confirm, Result, Missing, Error, Turn, Options, Items }
    public enum Request { None, Start, Figures, Games, Tracks, Quit }
    /// <summary>Entries of the pause menu and lines of the options page.</summary>
    public enum Entry { Resume, Controls, Options, Again, Tracks, Games }
    public enum Setting { First, Second, Sound, Music, Picture, Calm, Items }
    public enum Key { None, Left, Right, Up, Down, Cross, Circle, Square, Triangle, R1, R2, Options }

    /// <summary>What one controller asks of its vehicle. Restart and respawn stay set until the race has used them.</summary>
    public struct RacePad { public float steer; public bool gas, brake, drift, item, back, restart, respawn; }

    // Device ids are assigned by the Input System. No ordering or "current" controller.
    public sealed class ConsoleFlow
    {
        public const string Max = GameCast.Max, Sun = GameCast.Sun, Mili = GameCast.Mili;
        public static readonly (string id, string name)[] Figures = GameCast.Figures;
        /// <summary>Figures per row on the choice page.</summary>
        public const int Columns = 4;
        public static readonly (string title, string hint, string target)[] Games = {
            ("Golden Kombat", "Jetzt spielbar · 1–2 Spieler", "goldenkombat"),
            ("GoldenSchmidts Kart Adventure", "Party-Kart mit Items · 1–2 Spieler", "kart"),
            ("GoldenSchmidts Tricky Tracks", "Zeitfahren und Versus · 1–4 Spieler", "trickytracks"),
            ("Super Schulterkampf", "Plattformkampf", null),
            ("Roll It Up", "Brettspiel für den Spieleabend", null)
        };
        public static readonly int Playable = Array.FindAll(Games, g => g.target != null).Length;
        /// <summary>Index into <see cref="Games"/> of the chosen game.</summary>
        public int Game { get; private set; }
        public string Target => Games[Game].target;
        public bool Racing => Target != "goldenkombat";
        /// <summary>A race against bots: P1 only chooses the own figure, not an opponent.</summary>
        public bool Solo => Racing && !Two;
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
        /// <summary>Versus on one screen: the next person has been called and has not pressed yet.</summary>
        bool called;
        public bool Running => Match != null || raceOn;
        bool Done => raceOn ? raceDone : Match.done;
        public Page Screen { get; private set; } = Page.Home;
        public int Focus { get; private set; }
        public bool Two { get; private set; }
        public int Owner { get; private set; }
        public int HelpSide { get; private set; }
        /// <summary>The seat that steers the page: P1, in a pause its owner.</summary>
        public int Lead => Screen is Page.Pause or Page.Help or Page.Confirm || Running && Screen is Page.Options or Page.Items ? Owner : 0;
        public Request Pending { get; private set; }
        public KombatSim Match { get; private set; }
        public int BotSteps { get; private set; }
        public bool Frozen => Running && Screen is not (Page.Duel or Page.Result or Page.Turn);
        public string Error { get; private set; }

        // ---- options: ConsoleStart applies and keeps the switches, and it knows the connected devices ----

        public bool Sound = true, Music = true, Full = true, Calm;
        /// <summary>Connected controllers; <see cref="Board"/>: there is a keyboard too.</summary>
        public int[] Pads = Array.Empty<int>();
        public bool Board = true;
        bool Both => Two && devices[1] >= 0;
        public Setting[] Settings => Array.FindAll((Setting[])Enum.GetValues(typeof(Setting)), s => s != Setting.Second || Both);
        public Entry[] PauseMenu => Array.FindAll((Entry[])Enum.GetValues(typeof(Entry)), e => e != Entry.Tracks || Racing && !Cup);
        public bool IsOn(Setting s) => s switch { Setting.Sound => Sound, Setting.Music => Music, Setting.Picture => Full, Setting.Calm => Calm, _ => false };
        Page before;

        /// <summary>
        /// The next device for this seat: every controller, then the keyboard. If the other seat holds it, both change
        /// places; two people on one keyboard get a half each.
        /// </summary>
        void Rewire(int seat, int by)
        {
            int count = Pads.Length + (Board ? 1 : 0), now = Array.IndexOf(Pads, devices[seat]), other = 1 - seat;
            if (count < 2) return;
            int next = ((now < 0 ? Pads.Length : now) + by + count) % count;
            int device = next < Pads.Length ? Pads[next] : KeyMap.Left;
            if (Both && devices[other] == device && next < Pads.Length) devices[other] = devices[seat];
            devices[seat] = device;
            if (Both && KeyMap.Is(devices[0]) && KeyMap.Is(devices[1])) { devices[0] = KeyMap.Left; devices[1] = KeyMap.Right; }
        }

        void Set(Setting s, int by)
        {
            switch (s)
            {
                case Setting.First: case Setting.Second: Rewire(s == Setting.First ? 0 : 1, by); break;
                case Setting.Sound: Sound = !Sound; break;
                case Setting.Music: Music = !Music; break;
                case Setting.Picture: Full = !Full; break;
                case Setting.Calm: Calm = !Calm; break;
            }
        }
        /// <summary>A Grand Prix runs: its races follow each other, single ones cannot be repeated.</summary>
        public bool Cup => Racing && Tracks.Running;
        public string Question => confirm == Request.Quit ? "Spiel beenden?" : Cup ? "Grand Prix beenden?" :
            (Racing ? "Rennen " : "Duell ") + (confirm == Request.Start ? "neu starten?" : "verlassen?");
        readonly int[] devices = { -1, -1 };
        readonly int[] disconnected = { -1, -1 };
        readonly bool[] shadow = { false, true };
        readonly CombatKit.SideTap[] steps = { new(), new() };
        readonly int[] figures = { 0, 2 };
        readonly bool[] chosen = new bool[2];
        bool changeFigures;
        string[] rematch;
        Request confirm;
        Page previous;
        int previousFocus;
        public int Device(int seat) => devices[seat];
        public int Slot(int id) => id < 0 ? -1 : Array.IndexOf(devices, id);
        public string Label(int i) => i == 0 ? "P1" : Two ? "P2" : "BOT";
        public int FigureIndex(int i) => figures[i];
        public string FigureId(int i) => Figures[figures[i]].id;
        public string Name(int i) => Figures[figures[i]].name;
        public bool Chosen(int i) => chosen[i];
        /// <summary>The seat whose figure this player chooses now. Alone, P1 also chooses the opponent.</summary>
        public int Choosing(int i) => Two ? i : chosen[0] ? 1 : 0;
        public string Choice(int i) => Match.players[i].faction != "" ? Match.players[i].faction : shadow[i] ? "schatten" : "garde";
        public bool Human(int i) => i == 0 || Two;
        public int Missing => devices[0] < 0 ? 0 : Two && devices[1] < 0 ? 1 : -1;
        public static void Validate(string first, string second, Action<string> require)
        {
            if (first == second || !Array.Exists(Figures, f => f.id == first) || !Array.Exists(Figures, f => f.id == second))
                throw new InvalidOperationException($"Figurenpaar ungültig: {first}, {second}");
            require(first);
            require(second);
        }

        void Show(Page page, int focus = 0) { Screen = page; Focus = focus; }

        void Load(Request action)
        {
            if (action == Request.Start && Racing) Tracks.Begin();
            if (action == Request.Games)
            {
                devices[1] = -1;
                disconnected[0] = disconnected[1] = -1;
                Two = false;
                rematch = null; same = false;
            }
            else if (action == Request.Figures) { rematch = null; changeFigures = true; }
            else if (action == Request.Tracks) same = true;
            else if (action == Request.Quit) { Pending = action; return; }
            if (action != Request.Start && Racing) Tracks.End(dice.Next());
            Match = null;
            raceOn = raceDone = called = false;
            Array.Clear(Race, 0, 2);
            Pending = action;
            Show(Page.Loading);
        }

        public Request TakeRequest() { var result = Pending; Pending = Request.None; return result; }
        public void AtMenu()
        {
            // Without P1 the way starts at the choice of games, where any device takes the seat.
            bool seated = Error == null && devices[0] >= 0, figure = changeFigures && seated;
            changeFigures = false;
            same &= seated;
            if (Error == null && !seated) devices[1] = disconnected[1] = -1;
            if (Error != null) Show(Page.Error);
            else if (same) Show(Page.Track, Tracks.Index);
            else if (!figure) Show(Page.Games, Game);
            else if (Missing == 1) Show(Page.Join);
            else ChooseFigures();
        }

        void ChooseFigures()
        {
            chosen[0] = chosen[1] = false;
            // The last choice stays, unless the seat now belongs to the bot and may not have it.
            if (!Free(1, figures[1])) Step(1, 1);
            Show(Page.Figures);
        }

        /// <summary>No confirmed figure twice, and The Hot Mili only for a person (docs/approved-character-design.md).</summary>
        bool Free(int seat, int figure) => figure >= 0 && figure < Figures.Length && !(chosen[1 - seat] && figure == figures[1 - seat]) &&
            (Human(seat) || Figures[figure].id != Mili);

        void Step(int seat, int by)
        {
            int next = figures[seat];
            do next = (next + by + Figures.Length) % Figures.Length; while (!Free(seat, next));
            figures[seat] = next;
        }

        void Choose(int i, Key key)
        {
            int seat = Choosing(i);
            if (key == Key.Circle)
            {
                if (Two ? chosen[i] : chosen[0]) chosen[Two ? i : 0] = false;
                else if (i == 0) { devices[1] = disconnected[1] = -1; Show(Page.Mode, Two ? 1 : 0); }
            }
            else if (chosen[seat]) return;
            else if (key == Key.Cross)
            {
                chosen[seat] = true;
                if (figures[1 - seat] == figures[seat]) Step(1 - seat, 1);
                if (chosen[1 - seat] || Solo) Load(Request.Start);
            }
            else if (key == Key.Left || key == Key.Right) Step(seat, key == Key.Left ? -1 : 1);
            else if (key == Key.Up || key == Key.Down)
            {
                int next = figures[seat] + (key == Key.Up ? -Columns : Columns);
                if (Free(seat, next)) figures[seat] = next;
            }
        }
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
            raceOn = true; raceDone = called = false;
            Owner = 0;
            Show(Missing < 0 ? Page.Duel : Page.Missing);
        }

        public void RaceResult(string title, string text, (uint, string, string)[] rows, string again)
        {
            Outcome = (title, text, rows, again);
            raceDone = true;
            Result();
        }

        /// <summary>Versus: somebody else drives now. Any device may take the seat, so one controller can go round or everybody uses an own one.</summary>
        public void HandOver(string title, string text, (uint, string, string)[] rows)
        {
            Outcome = (title, text, rows, "Los!");
            called = true; Owner = 0;
            Array.Clear(Race, 0, 2);
            Show(Page.Turn);
        }

        void Resume() => Show(called ? Page.Turn : Page.Duel);

        public void HoldRace(int i, RacePad pad)
        {
            if (i < 0 || !raceOn || !Human(i)) return;
            bool drive = Screen == Page.Duel;
            pad.restart = drive && Race[i].restart; pad.respawn = drive && Race[i].respawn;
            Race[i] = drive ? pad : new RacePad { restart = Race[i].restart };
        }

        public void Result() { Owner = 0; Show(Page.Result); }

        void Pick(int i, string faction) =>
            Match.Press(i, "n", KombatSim.CommandOf(faction));

        void Again()
        {
            if (raceOn && Cup)
            {
                if (!Tracks.Plan.Last) Tracks.Next(); else { Tracks.End(dice.Next()); Tracks.Begin(); }
                Load(Request.Start); return;
            }
            // GoldenSchmidts Tricky Tracks restarts within the running scene; everything else is built anew.
            if (raceOn && Target == "trickytracks" && Tracks.Versus == 0) { raceDone = false; Array.Clear(Race, 0, 2); Race[0].restart = true; Show(Page.Duel); return; }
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
            if (Screen == Page.Turn) return;
            if (Running) Pause(i);
            else if (Screen == Page.Loading) return;
            else if (i == 0) { devices[1] = disconnected[1] = -1; same = false; Show(Page.Home); }
            else if (Screen == Page.Figures) Show(Page.Join);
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
            else if (key == Key.Square) Tracks.Roll(dice.Next());
            else Digit = -1;
        }

        void Ask(Request action)
        {
            previous = Screen; previousFocus = Focus; confirm = action;
            Show(Page.Confirm);
        }

        /// <summary>Every device moves on the options page, so nobody is locked out by a wrong choice; the way back takes one that has a seat.</summary>
        void Settle(int i, Key key, int delta, bool horizontal)
        {
            bool ok = key == Key.Cross, back = key is Key.Circle or Key.Options && i >= 0;
            if (Screen == Page.Items) { if (ok || key is Key.Circle or Key.Options) Show(Page.Options, Array.IndexOf(Settings, Setting.Items)); return; }
            var all = Settings;
            Focus = (Focus + all.Length + delta) % all.Length;
            if (back) Show(before, before == Page.Home ? 1 : Array.IndexOf(PauseMenu, Entry.Options));
            else if (ok && all[Focus] == Setting.Items) Show(Page.Items);
            else if (ok || horizontal) Set(all[Focus], key == Key.Left ? -1 : 1);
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
            if (Screen == Page.Turn)
            {
                if (ok) { devices[0] = device; called = false; Show(Page.Duel); }
                else if (i == 0 && (back || key == Key.Options)) Pause(0);
                return;
            }
            if (Screen is Page.Options or Page.Items) { Settle(i, key, delta, horizontal); return; }
            if (Screen == Page.Home && i < 0 && ok)
            {
                // The title belongs to whoever presses: another device takes the place of P1 over.
                bool first = devices[0] < 0;
                devices[0] = device; i = 0;
                if (!first) return;
            }
            if (Screen == Page.Games && devices[0] < 0 && ok) { devices[0] = device; return; }
            if (Screen == Page.Join && ok && i < 0) { devices[1] = device; ChooseFigures(); return; }
            if (i < 0) return;
            if (Screen == Page.Figures) { Choose(i, key); return; }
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
            if (i != Lead) return;
            void Move(int count) => Focus = (Focus + count + delta) % count;
            switch (Screen)
            {
                case Page.Home:
                    Move(3);
                    if (back || ok && Focus == 2) { Owner = 0; Ask(Request.Quit); }
                    else if (ok && Focus == 1) { Owner = 0; before = Page.Home; Show(Page.Options); }
                    else if (ok) Show(Page.Games);
                    break;
                case Page.Games:
                    if (horizontal) delta = key == Key.Right ? 1 : -1;
                    Move(Playable);
                    if (back) { Show(Page.Home); break; }
                    if (!ok) break;
                    Game = Focus;
                    if (Target == "trickytracks") { Two = false; devices[1] = -1; }
                    if (Racing) Show(Page.Track, Tracks.Index);
                    else Show(Page.Mode, Two ? 1 : 0);
                    break;
                case Page.Track:
                    if (Digit >= 0) { Dial(key, delta); break; }
                    // Up and down change the length, R1 switches between single race and Grand Prix.
                    if (delta != 0) Tracks.Want((Tracks.Size + 5 + delta) % 4 - 1, dice.Next());
                    else if (key == Key.R1) Tracks.SetCup(!Tracks.Cup, Tracks.Races, dice.Next());
                    else if (horizontal && Tracks.Cup) Tracks.SetCup(true, Tracks.Races == RaceCup.Sizes[0] ? RaceCup.Sizes[1] : RaceCup.Sizes[0], dice.Next());
                    else if (horizontal) Tracks.Leaf(key == Key.Right ? 1 : -1);
                    Focus = Tracks.Index;
                    if (key == Key.Square && Tracks.Cup) Tracks.Redraw(dice.Next());
                    else if (key == Key.Square) { Focus = Tracks.Fixed; Tracks.Select(Focus); Tracks.Roll(dice.Next()); }
                    else if (key == Key.Triangle && Tracks.Cup) break;
                    else if (key == Key.Triangle) { Focus = Tracks.Fixed; Tracks.Select(Focus); Digit = Digits - 1; }
                    else if (back) { same = false; devices[1] = -1; Two = false; Show(Page.Games, Game); }
                    else if (ok && (same && Missing < 0 || Tracks.Cup && !Tracks.kart)) Load(Request.Start);
                    else if (ok) Show(Page.Mode, !Tracks.kart ? Math.Max(0, Tracks.Versus - 1) : Two ? 1 : 0);
                    break;
                case Page.Mode when Racing && !Tracks.kart:
                    // Alone against the clock, or a Versus for two, three or four.
                    Move(TrickyDuel.MostPlayers);
                    if (back) Show(Page.Track, Tracks.Index);
                    else if (ok) { Tracks.SetVersus(Focus == 0 ? 0 : Focus + 1); Load(Request.Start); }
                    break;
                case Page.Mode:
                    Move(2); Two = Focus == 1;
                    if (back) { if (Racing) Show(Page.Track, Tracks.Index); else Show(Page.Games, Game); }
                    else if (ok && Two) Show(Page.Join);
                    else if (ok) ChooseFigures();
                    break;
                case Page.Join:
                    if (back) Show(Page.Mode, 1);
                    break;
                case Page.Pause:
                    var menu = PauseMenu;
                    Move(menu.Length);
                    if (back || key == Key.Options || ok && menu[Focus] == Entry.Resume) Resume();
                    else if (!ok) break;
                    else if (menu[Focus] == Entry.Controls) { HelpSide = Owner; Show(Page.Help); }
                    else if (menu[Focus] == Entry.Options) { before = Page.Pause; Show(Page.Options); }
                    else Ask(menu[Focus] == Entry.Games ? Request.Games : menu[Focus] == Entry.Tracks || Cup ? Request.Tracks : Request.Start);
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
                    else if (ok) Load(Racing ? Request.Tracks : Request.Figures);
                    break;
                case Page.Error:
                    if (back || ok) { Error = null; Show(Page.Games, Game); }
                    break;
            }
        }
    }
}

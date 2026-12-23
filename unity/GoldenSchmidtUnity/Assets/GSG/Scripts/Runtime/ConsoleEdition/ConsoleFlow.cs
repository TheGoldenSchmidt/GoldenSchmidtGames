using System;
using GSG.Kombat;

namespace GSG.ConsoleEdition
{
    public enum Page { Home, Games, Mode, Join, Figures, Loading, Duel, Pause, Help, Confirm, Result, Missing, Error }
    public enum Request { None, Start, Figures, Games, Quit }
    public enum Key { None, Left, Right, Up, Down, Cross, Circle, Square, Triangle, R1, R2, Options }

    // Device ids are assigned by the Input System. No ordering or "current" controller.
    public sealed class ConsoleFlow
    {
        public const string Max = "rig_max", Sun = "rig_sonnenschmied", Mili = "lab_mili";
        // Names as in the app (shared/characters.ts). The last figure belongs to admins: only their package has her files.
        public static readonly (string id, string name)[] Figures = {
            (Max, "Wikinger Max"), (Sun, "TheGoldenSchmidt"), ("lab_schmidt_forge", "TheGoldenSchmidt (neu)"),
            ("lab_max_forge", "Wikinger Max (neu)"), ("lab_kroesus", "Krösus"), (Mili, "The Hot Mili")
        };
        /// <summary>Figures per row on the choice page.</summary>
        public const int Columns = 3;
        public static readonly (string title, string hint, string target)[] Games = {
            ("Golden Kombat", "Jetzt spielbar · 1–2 Spieler", "goldenkombat"),
            ("Super Schulterkampf", "Plattformkampf", null),
            ("Golden Tricky Tracks", "Zeitrennen auf Zufallsstrecken", null),
            ("Fiesta Race", "Kart-Rennen auf Zufallsstrecken", null),
            ("Roll It Up", "Brettspiel für den Spieleabend", null)
        };
        public Page Screen { get; private set; } = Page.Home;
        public int Focus { get; private set; }
        public bool Two { get; private set; }
        /// <summary>Figures on offer: all, or without the admins' one.</summary>
        public int Offered { get; }
        public int Owner { get; private set; }
        public int HelpSide { get; private set; }
        public Request Pending { get; private set; }
        public KombatSim Match { get; private set; }
        public int BotSteps { get; private set; }
        public bool Frozen => Match != null && Screen != Page.Duel && Screen != Page.Result;
        public string Error { get; private set; }
        public string Question => confirm == Request.Quit ? "Spiel beenden?" :
            confirm == Request.Start ? "Duell neu starten?" : "Duell verlassen?";
        readonly int[] devices = { -1, -1 };
        readonly int[] disconnected = { -1, -1 };
        readonly bool[] shadow = { false, true };
        readonly int[] figures = { 0, 1 };
        readonly bool[] chosen = new bool[2];
        bool changeFigures;
        string[] rematch;
        Request confirm;
        Page previous;
        int previousFocus;
        public ConsoleFlow(bool admin = false) { Offered = Figures.Length - (admin ? 0 : 1); }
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
            if (action == Request.Games)
            {
                devices[1] = -1;
                disconnected[0] = disconnected[1] = -1;
                Two = false;
                rematch = null;
            }
            else if (action == Request.Figures) { rematch = null; changeFigures = true; }
            else if (action == Request.Quit) { Pending = action; return; }
            Match = null;
            Pending = action;
            Show(Page.Loading);
        }

        public Request TakeRequest() { var result = Pending; Pending = Request.None; return result; }
        public void AtMenu()
        {
            bool figure = changeFigures && Error == null && devices[0] >= 0;
            changeFigures = false;
            if (!figure) Show(Error == null ? Page.Games : Page.Error);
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

        /// <summary>No confirmed figure twice, and the admins' figure only for a person (docs/approved-character-design.md).</summary>
        bool Free(int seat, int figure) => figure >= 0 && figure < Offered && !(chosen[1 - seat] && figure == figures[1 - seat]) &&
            (Human(seat) || Figures[figure].id != Mili);

        void Step(int seat, int by)
        {
            int next = figures[seat];
            do next = (next + by + Offered) % Offered; while (!Free(seat, next));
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
                if (chosen[1 - seat]) Load(Request.Start);
                else if (figures[1 - seat] == figures[seat]) Step(1 - seat, 1);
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

        public void Result() { Owner = 0; Show(Page.Result); }

        void Pick(int i, string faction) =>
            Match.Press(i, "n", faction == "garde" ? KombatSim.CmdGarde : KombatSim.CmdSchatten);

        void Again()
        {
            if (Match.players[0].faction != "" && Match.players[1].faction != "")
                rematch = new[] { Match.players[0].faction, Match.players[1].faction };
            Load(Request.Start);
        }

        public void StepBot()
        {
            if (!Two && Screen == Page.Duel)
            {
                Match.ApplyBot(1, Match.Bot(1));
                BotSteps++;
            }
        }

        public void Hold(int i, KombatInput input)
        {
            if (i < 0 || Screen != Page.Duel || !Human(i)) return;
            input.hb = true;
            Match.inputs[i] = Active(i) ? input : new KombatInput { hb = true };
        }

        bool Active(int i) => Match.phase == "fight" ||
            (Match.phase == "finish" && Match.phaseAt >= 0 && Match.winner == Match.players[i].id);

        void Pause(int i)
        {
            Owner = i;
            for (int seat = 0; seat < 2; seat++)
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
            if (Match != null) Pause(i);
            else if (Screen == Page.Loading) return;
            else if (i == 0) { devices[1] = disconnected[1] = -1; Show(Page.Home); }
            else Show(Page.Join);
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
                        Owner = Match.done ? 0 : seat;
                        Show(Match.done ? Page.Result : Page.Pause);
                    }
                }
                return;
            }
            if (Screen == Page.Home && devices[0] < 0 && ok) { devices[0] = device; i = 0; }
            if (Screen == Page.Games && devices[0] < 0 && ok) { devices[0] = device; return; }
            if (Screen == Page.Join && ok && i < 0) { devices[1] = device; ChooseFigures(); return; }
            if (i < 0) return;
            if (Screen == Page.Figures) { Choose(i, key); return; }
            if (Screen == Page.Duel)
            {
                if (key == Key.Options) { Pause(i); return; }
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
                    if (back) Show(Page.Home);
                    else if (ok && Games[0].target == "goldenkombat") Show(Page.Mode, Two ? 1 : 0);
                    break;
                case Page.Mode:
                    Move(2); Two = Focus == 1;
                    if (back) Show(Page.Games);
                    else if (ok && Two) Show(Page.Join);
                    else if (ok) ChooseFigures();
                    break;
                case Page.Join:
                    if (back) Show(Page.Mode, 1);
                    break;
                case Page.Pause:
                    Move(4);
                    if (back || key == Key.Options || ok && Focus == 0) Show(Page.Duel);
                    else if (ok && Focus == 1) { HelpSide = Owner; Show(Page.Help); }
                    else if (ok) Ask(Focus == 2 ? Request.Start : Request.Games);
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
                    Move(4);
                    if (back || ok && Focus == 3) Load(Request.Games);
                    else if (ok && Focus == 0) Again();
                    else if (ok) Load(Focus == 1 ? Request.Start : Request.Figures);
                    break;
                case Page.Error:
                    if (back || ok) { Error = null; Show(Page.Games); }
                    break;
            }
        }
    }
}

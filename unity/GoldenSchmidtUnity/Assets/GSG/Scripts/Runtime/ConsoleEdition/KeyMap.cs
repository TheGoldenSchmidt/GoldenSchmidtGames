using System;
using System.Collections.Generic;
using System.Linq;
using GSG.Kombat;

namespace GSG.ConsoleEdition
{
    // One keyboard, up to two players: each half is a device of its own. While only one half has a seat, all keys play that seat.
    // Keys by position: no Y or Z, they change places between German and English keyboards.
    public static class KeyMap
    {
        public const int Left = 1000001, Right = 1000002;
        static readonly (Key key, string left, string right, string leftLabel, string rightLabel)[] Buttons = {
            (Key.Cross, "space", "enter", "Leertaste", "Enter"),
            (Key.Circle, "h", "l", "H", "L"),
            (Key.Square, "f", "j", "F", "J"),
            (Key.Triangle, "g", "k", "G", "K"),
            (Key.R1, "r", "u", "R", "U"),
            (Key.R2, "t", "i", "T", "I"),
            (Key.Left, "a", "leftArrow", "A", "←"),
            (Key.Right, "d", "rightArrow", "D", "→"),
            (Key.Up, "w", "upArrow", "W", "↑"),
            (Key.Down, "s", "downArrow", "S", "↓")
        };
        public const string Escape = "escape";
        /// <summary>Key names of the Input System with their half (0 left, 1 right).</summary>
        public static readonly Dictionary<string, (int half, Key key)> Controls = Buttons.Select(b => (b.left, 0, b.key))
            .Concat(Buttons.Select(b => (b.right, 1, b.key))).ToDictionary(c => c.Item1, c => (c.Item2, c.key));

        public static bool Is(int device) => device == Left || device == Right;
        static bool Shared(ConsoleFlow flow) => flow.Slot(Left) >= 0 && flow.Slot(Right) >= 0;

        /// <summary>The device a half plays for: its own seat, else the other half's. Where a seat is open, it takes that one.</summary>
        public static int Device(ConsoleFlow flow, int half)
        {
            int own = half == 0 ? Left : Right, other = half == 0 ? Right : Left;
            if (flow.Slot(own) >= 0) return own;
            if (flow.Slot(other) < 0) return Left;
            return flow.Screen is Page.Join or Page.Missing ? own : other;
        }

        /// <summary>Esc pauses the duel and goes back everywhere else, for the keyboard player whose turn it is.</summary>
        public static (int device, Key key) Back(ConsoleFlow flow)
        {
            int owner = flow.Device(flow.Screen is Page.Pause or Page.Help or Page.Confirm ? flow.Owner : 0);
            return (Is(owner) ? owner : flow.Slot(Left) < 0 && flow.Slot(Right) >= 0 ? Right : Left,
                flow.Screen == Page.Duel ? Key.Options : Key.Circle);
        }

        /// <summary>Held keys of a device as pad input. Diagonals are as long as on a directional pad.</summary>
        public static KombatInput Read(ConsoleFlow flow, int device, Func<string, bool> held)
        {
            int Down(Key key) => Controls.Any(c => c.Value.key == key && Device(flow, c.Value.half) == device && held(c.Key)) ? 1 : 0;
            int x = Down(Key.Right) - Down(Key.Left), y = Down(Key.Up) - Down(Key.Down);
            float length = x != 0 && y != 0 ? .70710678f : 1;
            return PadMap.Read(0, 0, x * length, y * length, Down(Key.R1) > 0);
        }

        // ---- names of the buttons on screen, by the device of the seat ----

        static int Reader(ConsoleFlow flow, int seat) => flow.Device(flow.Human(seat) ? seat : 0);

        /// <summary>The button as this seat has to press it. `all`: with the second key while one player has the whole keyboard.</summary>
        public static string Label(ConsoleFlow flow, int seat, Key key, bool all = false)
        {
            int device = Reader(flow, seat);
            if (!Is(device)) return PadMap.Label(key);
            if (key == Key.Options) return "Esc";
            var button = Array.Find(Buttons, b => b.key == key);
            if (Shared(flow)) return device == Left ? button.leftLabel : button.rightLabel;
            return all ? button.leftLabel + " / " + button.rightLabel : button.leftLabel;
        }

        public static string BackLabel(ConsoleFlow flow, int seat) => Is(Reader(flow, seat)) ? "Esc" : PadMap.Label(Key.Circle);

        public static string Steering(ConsoleFlow flow, int seat)
        {
            int device = Reader(flow, seat);
            return !Is(device) ? "Steuerkreuz" : !Shared(flow) ? "WASD / Pfeile" : device == Left ? "WASD" : "Pfeile";
        }

        /// <summary>What a player without a seat presses to get one.</summary>
        public static string Join(ConsoleFlow flow)
        {
            string pad = PadMap.Label(Key.Cross) + " am Controller";
            return Shared(flow) ? pad : pad + " oder " + (flow.Slot(Left) >= 0 ? "Enter" : "Leertaste");
        }

        public static string Name(ConsoleFlow flow, int seat)
        {
            int device = flow.Device(seat);
            return device < 0 ? "Noch frei" : !Is(device) ? "Controller" : !Shared(flow) ? "Tastatur" : device == Left ? "Tastatur links" : "Tastatur rechts";
        }
    }
}

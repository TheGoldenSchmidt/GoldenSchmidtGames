using System;
using System.Collections.Generic;
using GSG.Kombat;

namespace GSG.ConsoleEdition
{
    /// <summary>
    /// Buttons inside a text. A character of Unicode's private area stands for each button of the controller and two
    /// more enclose the name of a key; <see cref="ButtonSigns"/> draws them, so every hint can stay one plain string.
    /// </summary>
    public static class Sign
    {
        public const string Cross = "\uE001", Circle = "\uE002", Square = "\uE003", Triangle = "\uE004",
            L1 = "\uE005", R1 = "\uE006", L2 = "\uE007", R2 = "\uE008", Options = "\uE009", Stick = "\uE00A", Pad = "\uE00B", Sides = "\uE00C", UpDown = "\uE00D";
        const char Open = '\uE010', Close = '\uE011';
        public static string Cap(string key) => Open + key + Close;

        /// <summary>The pieces of a text in order: sign = the button, '\0' for words, <see cref="IsCap"/> for a key with its name.</summary>
        public static List<(char sign, string text)> Split(string line)
        {
            var parts = new List<(char, string)>();
            int from = 0;
            void Words(int to) { if (to > from) parts.Add(('\0', line.Substring(from, to - from))); }
            for (int i = 0; i < line.Length; i++)
            {
                char c = line[i];
                if (c < Cross[0] || c > Close) continue;
                Words(i);
                int end = c == Open ? line.IndexOf(Close, i) : i;
                parts.Add((c, c == Open ? line.Substring(i + 1, end - i - 1) : ""));
                from = (i = end) + 1;
            }
            Words(line.Length);
            return parts;
        }
        public static bool IsCap(char sign) => sign == Open;
    }

    public static class PadMap
    {
        public static readonly (Key key, string control, string label, string action, int? command)[] Buttons = {
            (Key.Cross, "buttonSouth", Sign.Cross, "Springen", KombatSim.CmdJump),
            (Key.Circle, "buttonEast", Sign.Circle, "Wurf", KombatSim.CmdThrow),
            (Key.Square, "buttonWest", Sign.Square, "Angriff", null),
            (Key.Triangle, "buttonNorth", Sign.Triangle, "Spezial", KombatSim.CmdSpecialV2),
            (Key.R1, "rightShoulder", Sign.R1, "Block halten / Ausbrechen", KombatSim.CmdBlock),
            (Key.R2, "rightTrigger", Sign.R2, "Ulti", KombatSim.CmdSuper),
            (Key.Options, "start", Sign.Options, "Pause", null)
        };
        public static int? Command(Key key) => Array.Find(Buttons, b => b.key == key).command;
        public static string Label(Key key) => Array.Find(Buttons, b => b.key == key).label;
        public static readonly (string label, string action)[] Kart = {
            (Sign.Stick, "Lenken"), (Sign.R2 + " / " + Sign.Cross, "Gas"), (Sign.L2, "Bremse, rückwärts"), (Sign.R1 + " / " + Sign.Square, "Hüpfen, halten zum Driften"),
            (Sign.L1 + " / " + Sign.Triangle, "Item einsetzen"), (Sign.Stick + " zurück + " + Sign.L1, "Item nach hinten werfen"), (Sign.Options, "Pause")
        };
        public static readonly (string label, string action)[] Tricky = {
            (Sign.Stick, "Lenken"), (Sign.R2 + " / " + Sign.Cross, "Gas"), (Sign.L2, "Bremse, kurz antippen zum Driften"), (Sign.R1 + " / " + Sign.Square, "Drift"),
            (Sign.Triangle, "Sofort neu starten"), (Sign.Circle, "Zum Kontrollpunkt"), (Sign.Options, "Pause")
        };

        /// <summary>Stick with a small dead zone and a fine middle; the cross steers fully.</summary>
        public static RacePad ReadRace(float x, float y, float dx, float dy, float r2, float l2, bool south, bool west, bool r1, bool l1, bool north)
        {
            const float dead = .12f;
            float a = Math.Abs(x), steer = a < dead ? 0f : Math.Sign(x) * (float)Math.Pow(Math.Min(1f, (a - dead) / (.96f - dead)), 1.35);
            if (dx != 0f) steer = Math.Sign(dx);
            return new RacePad { steer = steer, gas = south || r2 > .2f, brake = l2 > .2f, drift = west || r1, item = l1 || north, back = (dy != 0f ? dy : y) < -.5f };
        }

        public static KombatInput Read(float x, float y, float dx, float dy, bool block)
        {
            if (dx != 0 || dy != 0) { x = dx; y = dy; }
            else if (x*x + y*y < .04f) x = y = 0;
            return new KombatInput { x = x, y = -y, ha = block, hb = true };
        }
    }

    public sealed class PadEdges
    {
        readonly bool[] held = new bool[(int)Key.Options + 1];
        bool navigating;
        public bool Pressed(Key button, float value)
        {
            int k = (int)button;
            if (value <= .32f) held[k] = false;
            if (value < .6f || held[k]) return false;
            return held[k] = true;
        }

        public Key Direction(KombatInput input)
        {
            var magnitude = Math.Max(Math.Abs(input.x), Math.Abs(input.y));
            if (magnitude < .32) navigating = false;
            if (magnitude < .55 || navigating) return Key.None;
            navigating = true;
            if (Math.Abs(input.x) > Math.Abs(input.y)) return input.x < 0 ? Key.Left : Key.Right;
            return input.y < 0 ? Key.Up : Key.Down;
        }
    }
}

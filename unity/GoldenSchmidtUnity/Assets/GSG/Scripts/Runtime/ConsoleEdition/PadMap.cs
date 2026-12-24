using System;
using GSG.Kombat;

namespace GSG.ConsoleEdition
{
    public static class PadMap
    {
        public static readonly (Key key, string control, string label, string action, int? command)[] Buttons = {
            (Key.Cross, "buttonSouth", "Kreuz", "Springen", KombatSim.CmdJump),
            (Key.Circle, "buttonEast", "Kreis", "Wurf", KombatSim.CmdThrow),
            (Key.Square, "buttonWest", "Quadrat", "Angriff", null),
            (Key.Triangle, "buttonNorth", "Dreieck", "Spezial", KombatSim.CmdSpecialV2),
            (Key.R1, "rightShoulder", "R1", "Block halten / Ausbrechen", KombatSim.CmdBlock),
            (Key.R2, "rightTrigger", "R2", "Super", KombatSim.CmdSuper),
            (Key.Options, "start", "Options", "Pause", null)
        };
        public static int? Command(Key key) => Array.Find(Buttons, b => b.key == key).command;
        public static string Label(Key key) => Array.Find(Buttons, b => b.key == key).label;
        public static readonly (string label, string action)[] Kart = {
            ("Stick", "Lenken"), ("R2 / Kreuz", "Gas"), ("L2", "Bremse, rückwärts"), ("R1 / Quadrat", "Hüpfen, halten zum Driften"),
            ("L1 / Dreieck", "Item einsetzen"), ("Stick zurück + Item", "Nach hinten werfen"), ("Options", "Pause")
        };
        public static readonly (string label, string action)[] Tricky = {
            ("Stick", "Lenken"), ("R2 / Kreuz", "Gas"), ("L2", "Bremse, kurz antippen zum Driften"), ("R1 / Quadrat", "Drift"),
            ("Dreieck", "Sofort neu starten"), ("Kreis", "Zum Kontrollpunkt"), ("Options", "Pause")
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

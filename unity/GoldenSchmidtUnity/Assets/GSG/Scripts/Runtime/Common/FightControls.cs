using System;
using System.Runtime.InteropServices;
using UnityEngine;

namespace GSG
{
    /// <summary>
    /// Touch controls of the fighting games (Super Schulterkampf, Golden Kombat), chosen in the app per phone
    /// (src/matches/fightControls.ts): joystick ("stick") or direction keys ("dpad") and the key size ("s",
    /// "m", "l"). They arrive with the match setup, the live message "controls" and, for the test games, the
    /// address (?steuerung=dpad&amp;tasten=s). Sizes in CSS px, the same numbers as FIGHT_LAYOUT; the HUD
    /// converts them with <see cref="CssPerUnit"/>, so the keys are as large as in the web view on every phone.
    /// </summary>
    public static class FightControls
    {
        public const float Edge = 10f, Main = 66f, Ring = 50f, Radius = 78f, Extra = 44f, Gap = 10f, MinKey = 44f;
        public const float StickSize = 88f, KnobSize = 38f, Deadzone = 0.18f, DpadSize = 132f;
        /// <summary>Ring drawn inside the joystick: within it attacks are neutral (rules' profile „Plattform“).</summary>
        public const float Neutral = 0.35f;

        public static string Pad { get; private set; } = "stick";
        public static string Size { get; private set; } = "m";
        public static bool DirectionKeys => Pad == "dpad";
        public static float Scale => Size == "s" ? 0.85f : Size == "l" ? 1.2f : 1f;
        public static event Action Changed;

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern int GSG_CssWidth();
#else
        static int GSG_CssWidth() => 0;
#endif

        /// <summary>
        /// CSS px per panel unit. The panel scales with the screen (reference 420 × 860, linear match), so held
        /// sideways one unit is larger than a CSS px (about 1.0 to 1.4); 1 outside the browser.
        /// </summary>
        public static float CssPerUnit(float panelWidth)
        {
            int css = GSG_CssWidth();
            return css > 0 && panelWidth > 0f ? css / panelWidth : 1f;
        }

        /// <summary>Takes a choice; unknown values keep the current one.</summary>
        public static void Set(string pad, string size)
        {
            string p = pad == "stick" || pad == "dpad" ? pad : Pad, s = size == "s" || size == "m" || size == "l" ? size : Size;
            if (p == Pad && s == Size) return;
            Pad = p; Size = s;
            Changed?.Invoke();
        }

        /// <summary>The test games' address: ?steuerung=stick|dpad&amp;tasten=s|m|l.</summary>
        public static void FromLink() => Set(AppLink.Param("steuerung", Pad), AppLink.Param("tasten", Size));

        /// <summary>Direction keys: the finger around the cross's centre (panel units, y down) in eight sectors.</summary>
        public static Vector2 DpadVector(Vector2 d, float half)
        {
            if (d.magnitude < half * 0.22f) return Vector2.zero;
            float sector = Mathf.Round(Mathf.Atan2(d.y, d.x) / (Mathf.PI / 4f)) * (Mathf.PI / 4f);
            return new Vector2(Mathf.Round(Mathf.Cos(sector) * 1000f) / 1000f, Mathf.Round(Mathf.Sin(sector) * 1000f) / 1000f);
        }

        /// <summary>Joystick: neutral within the dead zone, beyond it the travel unchanged (clamped to 1).</summary>
        public static Vector2 StickVector(Vector2 d, float radius, float deadzone)
        {
            var k = d / radius;
            return k.magnitude < deadzone ? Vector2.zero : Vector2.ClampMagnitude(k, 1f);
        }
    }
}

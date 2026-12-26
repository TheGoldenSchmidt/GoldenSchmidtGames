using System;
using UnityEngine;

namespace GSG
{
    /// <summary>
    /// Parameters handed over by the app in the iframe address (?figur=rig_malik&amp;ruhig=1):
    /// the chosen figure, the reduced-motion preference and the fight controls of the phone.
    /// </summary>
    public static class AppLink
    {
#if UNITY_EDITOR
        /// <summary>Editor checks: stands in for the iframe address, e.g. "?figur=rig_max&amp;ruhig=1".</summary>
        public static string EditorUrl = "";
#endif

        public static string Param(string key, string fallback = "")
        {
            var url = Application.absoluteURL;
#if UNITY_EDITOR
            if (string.IsNullOrEmpty(url)) url = EditorUrl;
#endif
            if (string.IsNullOrEmpty(url)) return fallback;
            int q = url.IndexOf('?');
            if (q < 0) return fallback;
            var query = url.Substring(q + 1);
            int hash = query.IndexOf('#');
            if (hash >= 0) query = query.Substring(0, hash);
            foreach (var pair in query.Split('&'))
            {
                var kv = pair.Split('=');
                if (kv.Length == 2 && kv[0] == key) return Uri.UnescapeDataString(kv[1]);
            }
            return fallback;
        }

        public static string Figure => GameCast.Has(Param("figur", "")) ? Param("figur", "") : GameCast.Max;
        public static bool ReducedMotion => Param("ruhig") == "1";
        /// <summary>Pictures a second while playing: half with the app's power saving (boot.js lowers the resolution, too).</summary>
        public static int FrameRate => Param("sparen") == "1" ? 30 : 60;

        /// <summary>
        /// Title, pause and result show an almost still picture: half the frames, so the phone cools down.
        /// Only on one phone alone: a room sets its own rate (<see cref="MatchBridge"/>), so does the console.
        /// </summary>
        public static void Rest(bool on)
        {
            if (!MatchBridge.Online && !ConsoleEdition.ConsoleStart.Current) Application.targetFrameRate = on ? 30 : FrameRate;
        }

        public static void Apply()
        {
            Fx.Reduced = ReducedMotion;
            Hud.DebugInput = Param("debug") == "1";
            // The embedded match already received this phone's controls in "setup".
            // Only a stand-alone test scene takes them from its own address.
            if (!MatchBridge.Online) FightControls.FromLink();
            Application.targetFrameRate = FrameRate;
            // An admin figure is loaded from the app's file: start now, the game's figures swap in when it is there.
            LabFigures.Preload(Figure);
        }
    }
}

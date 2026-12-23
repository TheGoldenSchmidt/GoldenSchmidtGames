using System;
using UnityEngine;

namespace GSG.ConsoleEdition
{
    /// <summary>
    /// Full screen on every start, whatever size Unity remembers from an earlier window. F11 or Alt+Enter switches to a window
    /// that can be resized and maximised; the choice is kept.
    /// </summary>
    sealed class ConsoleWindow
    {
        const string Choice = "GSG.Console.Fenster";
        bool full = Screen.fullScreen;

        public ConsoleWindow()
        {
            bool given = Array.Exists(Environment.GetCommandLineArgs(), a => a.StartsWith("-screen-"));
            if (!given && !full && PlayerPrefs.GetInt(Choice, 0) == 0) Fill();
            Cursor.visible = !full;
        }

        static void Fill()
        {
            var display = Screen.mainWindowDisplayInfo;
            Screen.SetResolution(display.width, display.height, FullScreenMode.FullScreenWindow);
        }

        static void Shrink()
        {
            var display = Screen.mainWindowDisplayInfo;
            Screen.SetResolution(display.width * 3 / 4, display.height * 3 / 4, FullScreenMode.Windowed);
        }

        public void Toggle() { if (Screen.fullScreen) Shrink(); else Fill(); }

        public void Update()
        {
            if (Screen.fullScreen == full) return;
            full = Screen.fullScreen;
            // Unity's own Alt+Enter keeps the size of the screen: its title bar would lie outside.
            if (!full && Screen.width >= Screen.mainWindowDisplayInfo.width) Shrink();
            Cursor.visible = !full;
            PlayerPrefs.SetInt(Choice, full ? 0 : 1);
            PlayerPrefs.Save();
        }
    }
}

using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.SceneManagement;
using UnityEngine.UIElements;
using Cursor = UnityEngine.Cursor;

namespace GSG.ConsoleEdition
{
    [DefaultExecutionOrder(-100)]
    public sealed class ConsoleStart : MonoBehaviour
    {
        public static ConsoleStart Current { get; private set; }
        public ConsoleFlow Flow { get; private set; }
        public VisualElement FightLayer { get; private set; }
        readonly Dictionary<int, PadEdges> edges = new();
        InputAction changes;
        ConsoleView view;
        ConsoleStage stage;
        ConsoleWindow window;
        PanelSettings panel;
        int changedFrame = -1;
        bool focused = true;
        bool checking;

        void Awake()
        {
            if (Current) { Destroy(gameObject); return; }
            Current = this;
            DontDestroyOnLoad(gameObject);
            Flow = new ConsoleFlow();
            // Handle focus separately. Losing focus must not unpair physically connected pads.
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            Application.targetFrameRate = 60;
            window = new ConsoleWindow();
            Remembered();
            panel = Instantiate(Resources.Load<PanelSettings>("GSG/UI/Panel"));
            panel.referenceResolution = new Vector2Int(960, 540);
            panel.screenMatchMode = PanelScreenMatchMode.Expand;
            var doc = gameObject.AddComponent<UIDocument>();
            doc.panelSettings = panel;
            var root = doc.rootVisualElement;
            root.style.unityFont = Resources.Load<Font>("GSG/Fonts/Lexend-SemiBold");
            FightLayer = new VisualElement();
            FightLayer.StretchToParentSize();
            root.Add(FightLayer);
            view = new ConsoleView(root);
            StartCoroutine(Warm());
            changes = new InputAction("Console", InputActionType.PassThrough);
            foreach (var binding in PadMap.Buttons) changes.AddBinding("<Gamepad>/" + binding.control);
            changes.AddBinding("<Gamepad>/leftStick");
            changes.AddBinding("<Gamepad>/dpad");
            foreach (string key in KeyMap.Controls.Keys) changes.AddBinding("<Keyboard>/" + key);
            changes.AddBinding("<Keyboard>/" + KeyMap.Escape);
            changes.performed += Changed;
            changes.Enable();
            InputSystem.onDeviceChange += DeviceChanged;
            SceneManager.sceneLoaded += Loaded;
#if UNITY_STANDALONE || UNITY_EDITOR_WIN
            checking = Array.IndexOf(Environment.GetCommandLineArgs(), "-gsgCheck") >= 0;
            if (checking)
            {
                var check = new ConsoleCheck(Flow, panel);
                StartCoroutine(Array.IndexOf(Environment.GetCommandLineArgs(), "-gsgMeasure") >= 0 ? check.Measure() : check.Run());
            }
#endif
        }

        /// <summary>
        /// The title stands first. Everything else follows behind it, one piece after the other: tracks, pictures and the
        /// figures from files, so the choice shows them at once. Whoever is faster only waits for what they chose.
        /// </summary>
        IEnumerator Warm()
        {
            yield return null; yield return null;
            Racing.RaceMemory.Load(Racing.RaceChoice.Kart); Racing.RaceMemory.Load(Racing.RaceChoice.Tricky);
            for (var pictures = view.Preload(); pictures.MoveNext();) yield return null;
            foreach (var (id, _) in ConsoleFlow.Figures)
            {
                if (!LabFigures.Known(id)) continue;
                bool done = false;
                LabFigures.Request(id, _ => done = true);
                while (!done) yield return null;
            }
        }

        // ---- options page ------------------------------------------------------------------------

        const string Kept = "GSG.Console.";
        (bool sound, bool music, bool calm) applied;
        bool picture;

        void Remembered()
        {
            Flow.Sound = PlayerPrefs.GetInt(Kept + "Geraeusche", 1) == 1; Flow.Music = PlayerPrefs.GetInt(Kept + "Musik", 1) == 1;
            Flow.Calm = PlayerPrefs.GetInt(Kept + "Ruhig", 0) == 1 || Array.IndexOf(Environment.GetCommandLineArgs(), "-gsgReduced") >= 0;
            Flow.Full = picture = window.Full;
            Apply();
        }

        void Apply()
        {
            applied = (Flow.Sound, Flow.Music, Flow.Calm);
            Sfx.SfxOn = Flow.Sound; Sfx.MusicOn = Flow.Music; Fx.Reduced = Flow.Calm;
            if (Sfx.Instance) Sfx.Instance.ApplyGain();
        }

        void Options()
        {
            Flow.Board = Keyboard.current != null;
            if (Flow.Pads.Length != Gamepad.all.Count || !Gamepad.all.Select(p => p.deviceId).SequenceEqual(Flow.Pads)) Flow.Pads = Gamepad.all.Select(p => p.deviceId).ToArray();
            if (window.Update()) Flow.Full = picture = window.Full;
            if (Flow.Full != picture) { picture = Flow.Full; window.Toggle(); }
            if (applied == (Flow.Sound, Flow.Music, Flow.Calm)) return;
            Apply();
            PlayerPrefs.SetInt(Kept + "Geraeusche", Flow.Sound ? 1 : 0); PlayerPrefs.SetInt(Kept + "Musik", Flow.Music ? 1 : 0); PlayerPrefs.SetInt(Kept + "Ruhig", Flow.Calm ? 1 : 0);
            PlayerPrefs.Save();
        }

        void Loaded(Scene scene, LoadSceneMode mode)
        {
            if (scene.name == "ConsoleStart" && Flow.Screen == Page.Loading) Flow.AtMenu();
        }

        void OnDestroy()
        {
            if (Current != this) return;
            InputSystem.onDeviceChange -= DeviceChanged;
            SceneManager.sceneLoaded -= Loaded;
            changes?.Dispose();
            view?.Dispose();
            stage?.Dispose();
            Destroy(panel);
            Freeze(false);
            Cursor.visible = true;
            Current = null;
        }

        static Kombat.KombatInput Read(Gamepad pad)
        {
            var stick = pad.leftStick.ReadValue();
            var dpad = pad.dpad.ReadValue();
            return PadMap.Read(stick.x, stick.y, dpad.x, dpad.y, pad.rightShoulder.isPressed);
        }

        static RacePad ReadRace(Gamepad pad)
        {
            var stick = pad.leftStick.ReadValue();
            var dpad = pad.dpad.ReadValue();
            return PadMap.ReadRace(stick.x, stick.y, dpad.x, dpad.y, pad.rightTrigger.ReadValue(), pad.leftTrigger.ReadValue(),
                pad.buttonSouth.isPressed, pad.buttonWest.isPressed, pad.rightShoulder.isPressed, pad.leftShoulder.isPressed, pad.buttonNorth.isPressed);
        }

        static Func<string, bool> Held(Keyboard board) => name => board[name].IsPressed();

        PadEdges Edges(int id) => edges.TryGetValue(id, out var state) ? state : edges[id] = new PadEdges();

        // A pass-through event retains the direction of each press even between two rendered frames.
        void Changed(InputAction.CallbackContext ctx)
        {
            if (ctx.control.device is Keyboard board) { Typed(board, ctx.control.name, ctx.ReadValue<float>()); return; }
            if (!(ctx.control.device is Gamepad pad)) return;
            int id = pad.deviceId;
            var state = Edges(id);
            var input = Read(pad);
            Key key = Key.None;
            if (ctx.control == pad.leftStick || ctx.control == pad.dpad) key = state.Direction(input);
            else foreach (var button in PadMap.Buttons)
                if (ctx.control == pad[button.control] && state.Pressed(button.key, ctx.ReadValue<float>()))
                    key = button.key;
            Press(id, key, input);
        }

        void Typed(Keyboard board, string name, float value)
        {
            if (name == KeyMap.Escape)
            {
                if (!Edges(KeyMap.Left).Pressed(Key.Options, value)) return;
                var (device, back) = KeyMap.Back(Flow);
                Press(device, back, KeyMap.Read(Flow, device, Held(board)));
                return;
            }
            var (half, key) = KeyMap.Controls[name];
            // Each half has its own edges, also while both play the same seat.
            if (!Edges(half == 0 ? KeyMap.Left : KeyMap.Right).Pressed(key, value)) return;
            if (name == "enter" && board.altKey.isPressed) return; // switches between window and full screen
            int id = KeyMap.Device(Flow, half);
            Press(id, key, KeyMap.Read(Flow, id, Held(board)));
        }

        void Press(int id, Key key, Kombat.KombatInput input)
        {
            if (!focused || key == Key.None || changedFrame == Time.frameCount) return;
            var (before, focus) = (Flow.Screen, Flow.Focus);
            Flow.Press(id, key, input);
            if (Flow.Screen != before) { changedFrame = Time.frameCount; Sfx.Menu(key == Key.Circle ? "back" : "click"); }
            else if (before is Page.Duel or Page.Loading) return;
            else if (Flow.Focus != focus || key is Key.Left or Key.Right) Sfx.Menu("move");
            else if (key == Key.Cross) Sfx.Menu("click");
        }

        void DeviceChanged(InputDevice device, InputDeviceChange change)
        {
            if (!(change is InputDeviceChange.Removed or InputDeviceChange.Disconnected or InputDeviceChange.Disabled)) return;
            var gone = device is Gamepad ? new[] { device.deviceId } : device is Keyboard ? new[] { KeyMap.Right, KeyMap.Left } : new int[0];
            foreach (int id in gone)
            {
                edges.Remove(id);
                Flow.Disconnect(id);
            }
        }

        void OnApplicationFocus(bool value)
        {
            focused = value || checking;
            if (!focused) Flow.LostFocus();
        }

        static void Freeze(bool frozen)
        {
            Time.timeScale = frozen ? 0f : 1f;
            Fx.Paused = AudioListener.pause = frozen;
        }

        void Update()
        {
            Options();
            if (Keyboard.current?.f11Key.wasPressedThisFrame == true) window.Toggle();
            var request = Flow.TakeRequest();
            if (request == Request.Quit) { Application.Quit(); return; }
            if (request != Request.None)
            {
                FightLayer.Clear();
                Freeze(false);
                if (request == Request.Start && Flow.Racing) Racing.RaceMemory.Save(Flow.Tracks);
                if (request == Request.Start) StartCoroutine(Begin());
                else SceneManager.LoadScene("ConsoleStart");
            }
            if (!focused && Flow.Screen == Page.Duel) Flow.LostFocus();
            if (Fx.Paused != Flow.Frozen) Freeze(Flow.Frozen);
            foreach (var pad in Gamepad.all)
            {
                int seat = Flow.Slot(pad.deviceId);
                if (Flow.Racing) Flow.HoldRace(seat, ReadRace(pad));
                else Flow.Hold(seat, Read(pad), Time.unscaledTime * 1000.0);
            }
            if (Keyboard.current == null) return;
            foreach (int id in new[] { KeyMap.Left, KeyMap.Right })
            {
                int seat = Flow.Slot(id);
                if (seat < 0) continue;
                if (Flow.Racing) Flow.HoldRace(seat, KeyMap.ReadRace(Flow, id, Held(Keyboard.current)));
                else Flow.Hold(seat, KeyMap.Read(Flow, id, Held(Keyboard.current)), Time.unscaledTime * 1000.0);
            }
        }

        /// <summary>The games take their figures complete: wait for those whose file is still being read.</summary>
        IEnumerator Begin()
        {
            for (int i = 0; i < 2; i++)
            {
                if (!LabFigures.Known(Flow.FigureId(i))) continue;
                bool done = false;
                LabFigures.Request(Flow.FigureId(i), _ => done = true);
                while (!done) yield return null;
            }
            SceneManager.LoadScene(GameSwitch.Scene(Flow.Target));
        }

        void LateUpdate()
        {
            if (Flow.Screen == Page.Figures) (stage ??= new ConsoleStage()).Show(Flow);
            else if (stage != null) { stage.Dispose(); stage = null; }
            FightLayer.style.display = Flow.Screen == Page.Duel ? DisplayStyle.Flex : DisplayStyle.None;
            view.Render(Flow, stage?.Pictures);
        }
    }
}

using System;
using System.Collections.Generic;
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
        public readonly ConsoleFlow Flow = new();
        public VisualElement FightLayer { get; private set; }
        readonly Dictionary<int, PadEdges> edges = new();
        InputAction changes;
        ConsoleView view;
        PanelSettings panel;
        int changedFrame = -1;
        bool focused = true;
        bool checking;

        void Awake()
        {
            if (Current) { Destroy(gameObject); return; }
            Current = this;
            DontDestroyOnLoad(gameObject);
            // Handle focus separately. Losing focus must not unpair physically connected pads.
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            Application.targetFrameRate = 60;
            Cursor.visible = false;
            Fx.Reduced = Array.IndexOf(Environment.GetCommandLineArgs(), "-gsgReduced") >= 0;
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
            Racing.RaceMemory.Load(Racing.RaceChoice.Kart); Racing.RaceMemory.Load(Racing.RaceChoice.Tricky);
            changes = new InputAction("Console", InputActionType.PassThrough);
            foreach (var binding in PadMap.Buttons) changes.AddBinding("<Gamepad>/" + binding.control);
            changes.AddBinding("<Gamepad>/leftStick");
            changes.AddBinding("<Gamepad>/dpad");
            changes.performed += Changed;
            changes.Enable();
            InputSystem.onDeviceChange += DeviceChanged;
            SceneManager.sceneLoaded += Loaded;
#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
            checking = Array.IndexOf(Environment.GetCommandLineArgs(), "-gsgCheck") >= 0;
            if (checking)
            {
                var check = new ConsoleCheck(Flow, panel);
                StartCoroutine(Array.IndexOf(Environment.GetCommandLineArgs(), "-gsgMeasure") >= 0 ? check.Measure() : check.Run());
            }
#endif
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

        // A pass-through event retains the direction of each press even between two rendered frames.
        void Changed(InputAction.CallbackContext ctx)
        {
            if (!(ctx.control.device is Gamepad pad)) return;
            int id = pad.deviceId;
            if (!edges.TryGetValue(id, out var state)) edges[id] = state = new PadEdges();
            var input = Read(pad);
            Key key = Key.None;
            if (ctx.control == pad.leftStick || ctx.control == pad.dpad) key = state.Direction(input);
            else foreach (var button in PadMap.Buttons)
                if (ctx.control == pad[button.control] && state.Pressed(button.key, ctx.ReadValue<float>()))
                    key = button.key;
            if (!focused || key == Key.None || changedFrame == Time.frameCount) return;
            var before = Flow.Screen;
            Flow.Press(id, key, input);
            if (Flow.Screen != before) changedFrame = Time.frameCount;
        }

        void DeviceChanged(InputDevice device, InputDeviceChange change)
        {
            if (device is Gamepad && change is (InputDeviceChange.Removed or InputDeviceChange.Disconnected or InputDeviceChange.Disabled))
            {
                edges.Remove(device.deviceId);
                Flow.Disconnect(device.deviceId);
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
            var request = Flow.TakeRequest();
            if (request == Request.Quit) { Application.Quit(); return; }
            if (request != Request.None)
            {
                FightLayer.Clear();
                Freeze(false);
                if (request == Request.Start && Flow.Racing) Racing.RaceMemory.Save(Flow.Tracks);
                SceneManager.LoadScene(request == Request.Start ? GameSwitch.Scene(Flow.Target) : "ConsoleStart");
            }
            if (!focused && Flow.Screen == Page.Duel) Flow.LostFocus();
            if (Fx.Paused != Flow.Frozen) Freeze(Flow.Frozen);
            foreach (var pad in Gamepad.all)
                if (Flow.Racing) Flow.HoldRace(Flow.Slot(pad.deviceId), ReadRace(pad));
                else Flow.Hold(Flow.Slot(pad.deviceId), Read(pad), Time.unscaledTime * 1000.0);
        }

        void LateUpdate()
        {
            FightLayer.style.display = Flow.Screen == Page.Duel ? DisplayStyle.Flex : DisplayStyle.None;
            view.Render(Flow);
        }
    }
}

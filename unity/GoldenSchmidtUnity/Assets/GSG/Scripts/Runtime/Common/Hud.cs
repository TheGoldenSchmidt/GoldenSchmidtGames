using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using UnityEngine.UIElements;
using ETouch = UnityEngine.InputSystem.EnhancedTouch.Touch;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace GSG
{
    /// <summary>
    /// UI Toolkit HUD and touch input of both games (touch first, several fingers at once):
    /// a floating stick in the lower left, action buttons in the lower right, camera swipe in the
    /// rest of the screen, and taps on menu buttons. Every finger is hit-tested against the panel,
    /// so the drawn controls and the touch areas are always the same. The fighting games use the
    /// compact fight controls instead (<see cref="UseFightControls"/>).
    /// </summary>
    [DefaultExecutionOrder(-100)]
    public class Hud : MonoBehaviour
    {
        public static Hud Instance { get; private set; }

        public Vector2 Stick { get; private set; }
        /// <summary>Every change of the stick in this frame with the time of its touch (seconds, real time). A tap keeps its
        /// true length here; <see cref="Stick"/> alone shows it for at least two frames, however long they are.</summary>
        public readonly List<(Vector2 stick, double at)> StickChanges = new();
        public Vector2 Look { get; private set; }
        public Vector2 Aim { get; private set; }
        public bool Aiming { get; private set; }
        public event Action<Vector2> AimReleased;
        public bool AnyFingerDown => fingers.Count > 0;
        public float LastTouchTime { get; private set; } = -99f;

        public VisualElement Root { get; private set; }
        public bool InputEnabled = true;

        public enum Tone { Gold, Pink, Cyan, Stone }
        public enum Icon { Jump, Dive, Duck, Grab, Shove, Pause, Play, Left, Right, Turn, Aim, Fist, Kick, Shield, Spark, Flame }

        class Finger
        {
            public string role;
            public VisualElement element;
            public Vector2 origin, last, direction;
            public float start, travel;
        }

        /// <summary>A short tap on the 3D world (not on a control): screen position in pixels.</summary>
        public event Action<Vector2> WorldTap;

        readonly Dictionary<int, Finger> fingers = new();
        readonly HashSet<string> held = new(), pressedNow = new();
        readonly Dictionary<VisualElement, Action> taps = new();
        readonly Dictionary<string, VisualElement> actions = new();
        readonly Dictionary<string, Label> chips = new();
        readonly Dictionary<string, (VisualElement chip, VisualElement dot, Label text)> players = new();
        VisualElement zone, aimZone, aimHint, stickBase, stickKnob, actionBox, leftBox, top, strip, hint, toastBox, fade, overlayLayer;
        Label hintTitle, hintText, toast;
        Coroutine toastRoutine, fadeRoutine;
        Font title, text;
        const float StickRadius = 52f;
        // Stick geometry (the fight controls make it smaller and add a dead zone).
        float stickHalf = 64f, knobHalf = 29f, stickRadius = StickRadius, deadzone;
        bool controlsShown = true;

        public static Hud Create(string name = "Hud")
        {
            var go = new GameObject(name);
            go.SetActive(false);
            var doc = go.AddComponent<UIDocument>();
            doc.panelSettings = Resources.Load<PanelSettings>("GSG/UI/Panel");
            var hud = go.AddComponent<Hud>();
            go.SetActive(true);
            return hud;
        }

        void Awake() { Instance = this; }

        void OnEnable()
        {
            EnhancedTouchSupport.Enable();
            var doc = GetComponent<UIDocument>();
            Root = doc.rootVisualElement;
            Root.styleSheets.Add(Resources.Load<StyleSheet>("GSG/UI/Hud"));
            title = Resources.Load<Font>("GSG/Fonts/LilitaOne-Regular");
            text = Resources.Load<Font>("GSG/Fonts/Lexend-SemiBold");
            Root.AddToClassList("gsg-root");
            if (text) Root.style.unityFont = text;
            Root.pickingMode = PickingMode.Ignore;
            Build();
        }

        void OnDisable() { EnhancedTouchSupport.Disable(); }

        void OnDestroy() { if (fight) FightControls.Changed -= ApplyFight; }

        T Add<T>(VisualElement parent, T child, params string[] classes) where T : VisualElement
        {
            foreach (var c in classes) child.AddToClassList(c);
            parent.Add(child);
            return child;
        }

        Label Text(VisualElement parent, string value, string cls, bool heading = false)
        {
            var l = Add(parent, new Label(value), cls);
            l.pickingMode = PickingMode.Ignore;
            if (heading && title) l.style.unityFont = title;
            return l;
        }

        void Build()
        {
            zone = Add(Root, new VisualElement { name = "stick-zone" }, "gsg-zone");
            stickBase = Add(Root, new VisualElement { name = "stick-base" }, "gsg-stick-base");
            stickKnob = Add(stickBase, new VisualElement(), "gsg-stick-knob");
            stickBase.pickingMode = PickingMode.Ignore; stickKnob.pickingMode = PickingMode.Ignore;
            actionBox = Add(Root, new VisualElement { name = "actions" }, "gsg-actions");
            actionBox.pickingMode = PickingMode.Ignore;
            leftBox = Add(Root, new VisualElement { name = "actions-left" }, "gsg-actions", "gsg-actions--left");
            leftBox.pickingMode = PickingMode.Ignore;
            top = Add(Root, new VisualElement(), "gsg-top");
            top.pickingMode = PickingMode.Ignore;
            strip = Add(Root, new VisualElement(), "gsg-strip");
            strip.pickingMode = PickingMode.Ignore;
            hint = Add(Root, new VisualElement(), "gsg-hint", "is-hidden");
            hint.pickingMode = PickingMode.Ignore;
            var box = Add(hint, new VisualElement(), "gsg-hint__box");
            box.pickingMode = PickingMode.Ignore;
            hintTitle = Text(box, "", "gsg-hint__title", true);
            hintText = Text(box, "", "gsg-hint__text");
            toastBox = Add(Root, new VisualElement(), "gsg-toast");
            toastBox.pickingMode = PickingMode.Ignore;
            toast = Text(toastBox, "", "gsg-toast__text", true);
            toast.style.opacity = 0f;
            overlayLayer = Add(Root, new VisualElement(), "gsg-root");
            overlayLayer.pickingMode = PickingMode.Ignore;
            fade = Add(Root, new VisualElement(), "gsg-fade");
            fade.pickingMode = PickingMode.Ignore;
            RestStick();
        }

        // ---- building blocks ---------------------------------------------------------------

        /// <summary>An action button in the lower right, or with <paramref name="left"/> in the lower left (games without a stick).</summary>
        public void AddAction(string id, Icon icon, string label, Tone tone, bool left = false)
        {
            var b = Add(left ? leftBox : actionBox, new VisualElement { name = "btn-" + id }, "gsg-action", "gsg-action--" + tone.ToString().ToLowerInvariant());
            var cool = Add(b, new VisualElement(), "gsg-action__cool");
            cool.pickingMode = PickingMode.Ignore;
            var glyph = Add(b, new VisualElement(), "gsg-action__icon");
            glyph.pickingMode = PickingMode.Ignore;
            glyph.generateVisualContent += ctx => DrawIcon(ctx, icon, glyph.contentRect);
            Text(b, label, "gsg-action__label");
            actions[id] = b;
        }

        public void AddRoundButton(string name, Icon icon, Action onTap)
        {
            var b = Add(top, new VisualElement { name = name }, "gsg-round");
            var glyph = Add(b, new VisualElement(), "gsg-action__icon");
            glyph.style.width = 22; glyph.style.height = 22;
            glyph.pickingMode = PickingMode.Ignore;
            glyph.generateVisualContent += ctx => DrawIcon(ctx, icon, glyph.contentRect, Palette.Paper);
            Tap(b, onTap);
        }

        public void AddChip(string id, string value)
        {
            var c = Add(top, new VisualElement(), "gsg-chip");
            c.pickingMode = PickingMode.Ignore;
            chips[id] = Text(c, value, "gsg-chip__text");
        }

        public void SetChip(string id, string value)
        {
            if (chips.TryGetValue(id, out var l) && l.text != value) l.text = value;
        }

        public void SetChipColor(string id, Color color)
        {
            if (chips.TryGetValue(id, out var l)) l.parent.style.borderBottomColor = color;
        }

        public void ShowHint(string heading, string body)
        {
            hintTitle.text = heading; hintText.text = body;
            hint.EnableInClassList("is-hidden", string.IsNullOrEmpty(heading));
        }

        public void SetControlsVisible(bool visible)
        {
            controlsShown = visible;
            actionBox.EnableInClassList("is-hidden", !visible);
            leftBox.EnableInClassList("is-hidden", !visible);
            aimZone?.EnableInClassList("is-hidden", !visible);
            ShowMovement();
        }

        bool stickUsed = true;
        /// <summary>Games steered only with buttons hide the stick and its touch zone for good.</summary>
        public void UseStick(bool on) { stickUsed = on; ShowMovement(); }

        /// <summary>Stick and its zone, or in the fight controls the direction keys when chosen.</summary>
        void ShowMovement()
        {
            bool keys = fight && FightControls.DirectionKeys, stick = controlsShown && stickUsed && !keys;
            zone.EnableInClassList("is-hidden", !stick);
            stickBase.EnableInClassList("is-hidden", !stick);
            dpad?.EnableInClassList("is-hidden", !(controlsShown && keys));
        }

        public void UseAim()
        {
            aimZone = new VisualElement { name = "aim-zone" };
            aimZone.AddToClassList("gsg-zone");
            aimZone.style.left = StyleKeyword.Auto;
            aimZone.style.right = 0f;
            aimZone.style.width = Length.Percent(48f);
            Root.Insert(Root.IndexOf(zone) + 1, aimZone);

            aimHint = Add(actionBox, new VisualElement(), "gsg-action", "gsg-action--aim");
            aimHint.pickingMode = PickingMode.Ignore;
            var glyph = Add(aimHint, new VisualElement(), "gsg-action__icon");
            glyph.pickingMode = PickingMode.Ignore;
            glyph.generateVisualContent += ctx => DrawIcon(ctx, Icon.Aim, glyph.contentRect, Palette.Paper);
            Text(aimHint, "Zielen", "gsg-action__label").style.color = Palette.Paper;
        }

        public void SetTopVisible(bool visible) { top.EnableInClassList("is-hidden", !visible); strip.EnableInClassList("is-hidden", !visible); }

        /// <summary>A player chip in the strip under the top row: colour dot, text; active = gold border, dim = out.</summary>
        public void SetPlayer(string id, Color color, string value, bool active, bool dim)
        {
            if (!players.TryGetValue(id, out var p))
            {
                var chip = Add(strip, new VisualElement(), "gsg-player");
                chip.pickingMode = PickingMode.Ignore;
                var dot = Add(chip, new VisualElement(), "gsg-player__dot");
                dot.pickingMode = PickingMode.Ignore;
                p = (chip, dot, Text(chip, "", "gsg-player__text"));
                players[id] = p;
            }
            p.dot.style.backgroundColor = color;
            if (p.text.text != value) p.text.text = value;
            p.chip.EnableInClassList("is-active", active);
            p.chip.EnableInClassList("is-dim", dim);
        }

        /// <summary>Cooldown overlay: 1 = just used, 0 = ready.</summary>
        public void SetCooldown(string id, float remaining)
        {
            if (!actions.TryGetValue(id, out var b)) return;
            b[0].style.height = Length.Percent(Mathf.Clamp01(remaining) * 100f);
        }

        public void SetActionEnabled(string id, bool on)
        {
            if (actions.TryGetValue(id, out var b)) b.EnableInClassList("is-off", !on);
        }

        public void Tap(VisualElement element, Action onTap)
        {
            element.pickingMode = PickingMode.Position;
            taps[element] = onTap;
        }

        /// <summary>A centred paper panel; returns the overlay (remove it with <see cref="Close"/>).</summary>
        public VisualElement Panel(string kicker, string heading, string body, IList<(string label, Tone tone, Action action)> buttons, bool clear = false)
        {
            var overlay = Add(overlayLayer, new VisualElement(), "gsg-overlay");
            if (clear) overlay.AddToClassList("gsg-overlay--clear");
            if (buttons.Count > 4) overlay.AddToClassList("gsg-overlay--many");
            overlay.pickingMode = PickingMode.Position;
            var panel = Add(overlay, new VisualElement(), "gsg-panel");
            panel.pickingMode = PickingMode.Ignore;
            if (!string.IsNullOrEmpty(kicker)) Text(panel, kicker.ToUpperInvariant(), "gsg-panel__kicker");
            Text(panel, heading, "gsg-panel__title", true);
            if (!string.IsNullOrEmpty(body)) Text(panel, body, "gsg-panel__text");
            var rows = Add(panel, new VisualElement { name = "rows" }, "gsg-panel__rows");
            rows.pickingMode = PickingMode.Ignore;
            var group = Add(panel, new VisualElement(), "gsg-buttons");
            group.pickingMode = PickingMode.Ignore;
            foreach (var (label, tone, action) in buttons)
            {
                var b = Add(group, new VisualElement(), "gsg-button", tone == Tone.Gold ? "gsg-button--gold" : "gsg-button--stone");
                Text(b, label, "gsg-button__text", true);
                Tap(b, () => { Sfx.Play("click"); action?.Invoke(); });
            }
            StartCoroutine(Ease.Tween(0.28f, k => { panel.style.scale = new Scale(Vector3.one * Mathf.LerpUnclamped(0.85f, 1f, k)); overlay.style.opacity = Mathf.Clamp01(k * 1.5f); }, Ease.OutBack));
            return overlay;
        }

        public void AddRow(VisualElement overlay, Color dot, string name, string value)
        {
            var rows = overlay.Q("rows");
            var row = Add(rows, new VisualElement(), "gsg-row");
            row.pickingMode = PickingMode.Ignore;
            var d = Add(row, new VisualElement(), "gsg-row__dot");
            d.style.backgroundColor = dot; d.pickingMode = PickingMode.Ignore;
            Text(row, name, "gsg-row__name");
            Text(row, value, "gsg-row__value");
        }

        public void Close(VisualElement overlay)
        {
            if (overlay == null) return;
            foreach (var e in overlay.Query<VisualElement>().ToList()) taps.Remove(e);
            overlay.RemoveFromHierarchy();
        }

        public bool HasOverlay => overlayLayer.childCount > 0;

        public void Toast(string message, Color color, float seconds = 1.3f)
        {
            if (toastRoutine != null) StopCoroutine(toastRoutine);
            toastRoutine = StartCoroutine(ToastRoutine(message, color, seconds));
        }

        IEnumerator ToastRoutine(string message, Color color, float seconds)
        {
            toast.text = message; toast.style.color = color;
            yield return Ease.Tween(0.32f, k => { toast.style.opacity = Mathf.Clamp01(k * 2f); toast.style.scale = new Scale(Vector3.one * Mathf.LerpUnclamped(0.4f, 1f, k)); }, Ease.OutBack);
            yield return new WaitForSecondsRealtime(seconds);
            yield return Ease.Tween(0.22f, k => { toast.style.opacity = 1f - k; toast.style.translate = new Translate(0, -18f * k); }, Ease.OutCubic);
            toast.style.translate = new Translate(0, 0);
            toastRoutine = null;
        }

        public void Fade(float to, float seconds = 0.3f)
        {
            if (fadeRoutine != null) StopCoroutine(fadeRoutine);
            float from = fade.resolvedStyle.opacity;
            fadeRoutine = StartCoroutine(Ease.Tween(seconds, k => fade.style.opacity = Mathf.Lerp(from, to, k), Ease.OutCubic));
        }

        /// <summary>A thin progress bar at the very top (round timer).</summary>
        public VisualElement Bar()
        {
            var bar = Add(Root, new VisualElement(), "gsg-bar");
            bar.pickingMode = PickingMode.Ignore;
            var fill = Add(bar, new VisualElement(), "gsg-bar__fill");
            fill.pickingMode = PickingMode.Ignore;
            return fill;
        }

        // ---- input -------------------------------------------------------------------------

        /// <summary>?debug=1: log every finger (position, hit element, role) to the browser console.</summary>
        public static bool DebugInput;

        public bool Held(string id) => InputEnabled && (held.Contains(id) || simHeld.Contains(id));
        public bool Pressed(string id) => InputEnabled && pressedNow.Contains(id);

        readonly HashSet<int> seen = new();
        readonly HashSet<string> simHeld = new();
        string simPress;
        Vector2? simStick;

        /// <summary>Automated checks (editor play mode): drive the stick and buttons without touches.</summary>
        public void Simulate(Vector2? stick, string press = null, params string[] hold)
        {
            simStick = stick;
            simPress = press;
            simHeld.Clear();
            foreach (var h in hold) simHeld.Add(h);
        }

        void Update()
        {
            pressedNow.Clear();
            StickChanges.Clear();
            var stick = Stick;
            Look = Vector2.zero;
            if (simPress != null) { pressedNow.Add(simPress); simPress = null; }
            if (simStick.HasValue) Stick = simStick.Value;
            if (Root?.panel == null) return;
            seen.Clear();
            foreach (var t in ETouch.activeTouches)
            {
                seen.Add(t.touchId);
                LastTouchTime = Time.unscaledTime;
                bool ending = t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled;
                if (!fingers.ContainsKey(t.touchId))
                {
                    // A quick tap can begin and end between two frames: still count it.
                    Begin(t.touchId, ending ? t.startScreenPosition : t.screenPosition);
                    NoteStick(ref stick, t.startTime);
                    if (ending) End(t.touchId, t.screenPosition, t.phase == TouchPhase.Canceled);
                }
                else if (ending) End(t.touchId, t.screenPosition, t.phase == TouchPhase.Canceled);
                else Move(t.touchId, t.screenPosition);
                NoteStick(ref stick, t.time);
            }
            // Mouse only when no touch happened recently (browsers emulate mouse after touches).
            var mouse = Mouse.current;
            if (mouse != null && Time.unscaledTime - LastTouchTime > 1f)
            {
                const int id = -1;
                var p = mouse.position.ReadValue();
                if (mouse.leftButton.isPressed) { seen.Add(id); if (!fingers.ContainsKey(id)) Begin(id, p); else Move(id, p); }
                else if (fingers.ContainsKey(id)) { End(id, p); }
            }
            if (fingers.Count > 0)
            {
                var stale = new List<int>();
                foreach (var id in fingers.Keys) if (!seen.Contains(id)) stale.Add(id);
                foreach (var id in stale) End(id, default, canceled: true);
            }
            if (!InputEnabled) { Stick = Vector2.zero; }
            NoteStick(ref stick, Time.realtimeSinceStartupAsDouble);
        }

        void NoteStick(ref Vector2 last, double at)
        {
            if (Stick == last) return;
            StickChanges.Add((last = Stick, at));
        }

        Vector2 ToPanel(Vector2 screen) => RuntimePanelUtils.ScreenToPanel(Root.panel, new Vector2(screen.x, Screen.height - screen.y));

        void Begin(int id, Vector2 screen)
        {
            var p = ToPanel(screen);
            var f = new Finger { origin = p, last = p, role = "look", start = Time.unscaledTime };
            var picked = Root.panel.Pick(p);
            for (var e = picked; e != null; e = e.parent)
            {
                if (taps.ContainsKey(e)) { f.role = "tap"; f.element = e; e.AddToClassList("is-pressed"); break; }
                if (e.name != null && e.name.StartsWith("btn-") && InputEnabled)
                {
                    f.role = e.name.Substring(4); f.element = e;
                    if (!e.ClassListContains("is-off")) { held.Add(f.role); pressedNow.Add(f.role); }
                    e.AddToClassList("is-pressed");
                    break;
                }
                if (e == zone && InputEnabled)
                {
                    if (fight && StickFinger() != int.MinValue) f.role = "none";
                    else { f.role = "stick"; ShowStick(p); }
                    break;
                }
                if (e == dpad && InputEnabled) { f.role = "dpad"; break; }
                if (e == aimZone && InputEnabled && !HasOverlay)
                {
                    f.role = Aiming ? "none" : "aim";
                    if (!Aiming) { Aiming = true; aimHint.AddToClassList("is-pressed"); }
                    break;
                }
                // Overlays and panels marked gsg-block swallow touches that hit no button.
                if (e.ClassListContains("gsg-overlay") || e.ClassListContains("gsg-block")) { f.role = "none"; break; }
            }
            if (f.role == "look" && (!InputEnabled || HasOverlay)) f.role = "none";
            fingers[id] = f;
            if (f.role == "dpad") DpadAt(f, p);
            if (DebugInput) Debug.Log($"[GSG] Finger {id} an {screen} → Panel {p} (Bildschirm {Screen.width}×{Screen.height}) trifft '{picked?.name}' [{string.Join(" ", picked?.GetClasses() ?? new string[0])}] → {f.role}");
        }

        void Move(int id, Vector2 screen)
        {
            var f = fingers[id];
            var p = ToPanel(screen);
            if (f.role == "stick")
            {
                var d = p - f.origin;
                if (d.magnitude > stickRadius * 1.25f) f.origin = p - d.normalized * stickRadius * 1.25f;
                d = p - f.origin;
                var k = FightControls.StickVector(d, stickRadius, deadzone);
                Stick = new Vector2(k.x, -k.y);
                PlaceStick(f.origin, Vector2.ClampMagnitude(d, stickRadius));
            }
            else if (f.role == "dpad") DpadAt(f, p);
            else if (f.role == "aim") Aim = AimDirection(p - f.origin);
            else if (f.role == "look") Look += p - f.last;
            f.travel += (p - f.last).magnitude;
            f.last = p;
        }

        static Vector2 AimDirection(Vector2 delta) => delta.sqrMagnitude >= 12f * 12f
            ? new Vector2(delta.x, -delta.y).normalized : Vector2.zero;

        void End(int id, Vector2 screen, bool canceled = false)
        {
            var f = fingers[id];
            fingers.Remove(id);
            if (f.element != null) f.element.RemoveFromClassList("is-pressed");
            if (f.role == "stick") { Stick = Vector2.zero; RestStick(); }
            else if (f.role == "dpad") CombineDirections();
            else if (f.role == "aim")
            {
                Aiming = false;
                Aim = Vector2.zero;
                aimHint.RemoveFromClassList("is-pressed");
                if (!canceled && InputEnabled) AimReleased?.Invoke(AimDirection(ToPanel(screen) - f.origin));
            }
            else if (f.role == "tap")
            {
                if (canceled) return;
                var p = ToPanel(screen);
                if (f.element.worldBound.Contains(p) && taps.TryGetValue(f.element, out var a)) a?.Invoke();
            }
            else if (f.role == "look")
            {
                if (!canceled && f.travel < 12f && Time.unscaledTime - f.start < 0.45f) WorldTap?.Invoke(screen);
            }
            else if (f.role != "none") held.Remove(f.role);
        }

        /// <summary>Forgets the tap handlers of an element and its children (before rebuilding it).</summary>
        public void Untap(VisualElement element)
        {
            foreach (var e in element.Query<VisualElement>().ToList()) taps.Remove(e);
        }

        public void ReleaseAll()
        {
            foreach (var f in fingers.Values) f.element?.RemoveFromClassList("is-pressed");
            fingers.Clear(); held.Clear(); Stick = Vector2.zero; RestStick(); LightArms(Vector2.zero);
            Aiming = false; Aim = Vector2.zero;
            aimHint?.RemoveFromClassList("is-pressed");
        }

        void ShowStick(Vector2 at)
        {
            stickBase.style.opacity = 1f;
            PlaceStick(at, Vector2.zero);
        }

        // The base's border is 3 units: children sit inside it.
        void PlaceStick(Vector2 center, Vector2 knob)
        {
            stickBase.style.right = stickBase.style.bottom = StyleKeyword.Auto;
            stickBase.style.left = center.x - stickHalf; stickBase.style.top = center.y - stickHalf;
            stickKnob.style.left = stickHalf - knobHalf - 3f + knob.x; stickKnob.style.top = stickHalf - knobHalf - 3f + knob.y;
        }

        void RestStick()
        {
            if (stickBase == null) return;
            stickBase.style.opacity = 0.55f * (fight ? FightControls.Opacity : 1f);
            stickBase.style.position = Position.Absolute;
            // The resting stick uses the selected edge. A floating stick uses panel coordinates.
            SetEdge(stickBase, fight && FightControls.MovementRight, fight ? FightControls.Edge * unit : 34f);
            stickBase.style.bottom = fight ? FightControls.Edge * unit : 40f; stickBase.style.top = StyleKeyword.Auto;
            stickKnob.style.left = stickHalf - knobHalf - 3f; stickKnob.style.top = stickHalf - knobHalf - 3f;
        }

        // ---- fight controls ------------------------------------------------------------------

        /// <summary>Places of the fight keys: Main in the lower right corner, Left/Diag/Up on a quarter circle around it, EdgeUp and EdgeLeft further out on the right and bottom edge.</summary>
        public enum FightSlot { Main, Left, Diag, Up, EdgeUp, EdgeLeft }

        bool fight;
        VisualElement dpad, stickRing;
        readonly VisualElement[] arms = new VisualElement[4];
        readonly Dictionary<string, FightSlot> fightSlots = new();
        static readonly Vector2[] ArmDirs = { new(0f, -1f), new(1f, 0f), new(0f, 1f), new(-1f, 0f) };
        Vector2 lit;
        // Panel units per CSS px: the fight controls keep their CSS sizes (FightControls.CssPerUnit).
        float unit = 1f;

        /// <summary>
        /// Compact controls of the fighting games, as in the web view: joystick (floating, with dead zone and the
        /// ring of neutral attacks) or fixed direction keys at the left edge, the thumb arc in the lower right
        /// corner (<see cref="AddFightAction"/>). Follows <see cref="FightControls"/> live.
        /// </summary>
        public void UseFightControls()
        {
            if (fight) return;
            fight = true;
            zone.style.width = Length.Percent(46f); zone.style.height = Length.Percent(72f);
            stickRing = new VisualElement { pickingMode = PickingMode.Ignore };
            stickRing.AddToClassList("gsg-stick-ring");
            stickBase.Insert(0, stickRing);
            dpad = new VisualElement { name = "dpad" };
            dpad.AddToClassList("gsg-dpad");
            Root.Insert(Root.IndexOf(zone) + 1, dpad);
            Add(dpad, new VisualElement(), "gsg-dpad__bar", "gsg-dpad__bar--v").pickingMode = PickingMode.Ignore;
            Add(dpad, new VisualElement(), "gsg-dpad__bar", "gsg-dpad__bar--h").pickingMode = PickingMode.Ignore;
            for (int i = 0; i < 4; i++)
            {
                var arm = Add(dpad, new VisualElement(), "gsg-dpad__arm");
                arm.pickingMode = PickingMode.Ignore;
                var dir = ArmDirs[i];
                arm.generateVisualContent += ctx => DrawArm(ctx, arm, dir);
                arms[i] = arm;
            }
            // Fight keys sit absolutely in the whole frame.
            actionBox.style.left = 0; actionBox.style.top = 0; actionBox.style.right = 0; actionBox.style.bottom = 0;
            actionBox.style.width = StyleKeyword.Auto; actionBox.style.height = StyleKeyword.Auto;
            FightControls.Changed += ApplyFight;
            // The panel's scale is known after its first layout and changes with the frame's size.
            Root.RegisterCallback<GeometryChangedEvent>(_ =>
            {
                float u = 1f / FightControls.CssPerUnit(Root.layout.width);
                if (Mathf.Abs(u - unit) > 0.005f) { unit = u; LayoutFight(); }
            });
            ApplyFight();
        }

        /// <summary>A fight key in its slot of the thumb arc (call <see cref="UseFightControls"/> first).</summary>
        public void AddFightAction(string id, Icon icon, string label, Tone tone, FightSlot slot)
        {
            AddAction(id, icon, label, tone);
            fightSlots[id] = slot;
            PlaceFightKey(id);
        }

        /// <summary>After a change of the choice: fingers on the controls are let go, then everything is placed anew.</summary>
        void ApplyFight()
        {
            if (!fight) return;
            // Keep the touch ids until lift. Otherwise the next frame would interpret a held
            // thumb as a new press on the button that just moved underneath it.
            foreach (var f in fingers.Values)
            {
                f.element?.RemoveFromClassList("is-pressed");
                f.role = "none";
            }
            held.Clear(); pressedNow.Clear(); Stick = Vector2.zero; LightArms(Vector2.zero);
            LayoutFight();
        }

        /// <summary>Sizes and places of stick, direction keys and fight keys (CSS sizes × size × units per CSS px).</summary>
        void LayoutFight()
        {
            float k = FightControls.Scale * unit, edge = FightControls.Edge * unit;
            stickHalf = FightControls.StickSize * k / 2f; knobHalf = FightControls.KnobSize * k / 2f;
            stickRadius = stickHalf; deadzone = FightControls.Deadzone;
            Square(stickBase, stickHalf * 2f);
            Square(stickKnob, knobHalf * 2f);
            float ring = stickHalf * 2f * FightControls.Neutral;
            Square(stickRing, ring);
            stickRing.style.position = Position.Absolute;
            stickRing.style.left = stickRing.style.top = stickHalf - ring / 2f - 3f;
            float d = FightControls.DpadSize * k, third = d / 3f;
            SetEdge(zone, FightControls.MovementRight, 0);
            SetEdge(dpad, FightControls.MovementRight, edge);
            dpad.style.bottom = edge;
            actionBox.style.opacity = dpad.style.opacity = FightControls.Opacity;
            dpad.style.width = d; dpad.style.height = d;
            var v = dpad[0].style; v.left = third; v.top = 0; v.width = third; v.height = d;
            var h = dpad[1].style; h.left = 0; h.top = third; h.width = d; h.height = third;
            for (int i = 0; i < 4; i++)
            {
                var a = arms[i].style;
                a.width = third; a.height = third;
                a.left = third + ArmDirs[i].x * third; a.top = third + ArmDirs[i].y * third;
            }
            foreach (var id in fightSlots.Keys) PlaceFightKey(id);
            if (!fingers.ContainsKey(StickFinger())) RestStick();
            ShowMovement();
        }

        int StickFinger() { foreach (var pair in fingers) if (pair.Value.role == "stick") return pair.Key; return int.MinValue; }

        void PlaceFightKey(string id)
        {
            if (!fight || !actions.TryGetValue(id, out var e) || !fightSlots.TryGetValue(id, out var slot)) return;
            float k = FightControls.Scale * unit, E = FightControls.Edge * unit, main = FightControls.Main * k, c = main / 2f;
            float ring = Mathf.Max(FightControls.MinKey * unit, FightControls.Ring * k), extra = FightControls.Extra * unit;
            float rad = FightControls.Radius * k, gap = FightControls.Gap * k, diag = rad * 0.7071f;
            (float size, float offset, float bottom) = slot switch
            {
                FightSlot.Left => (ring, E + c + rad - ring / 2f, E + c - ring / 2f),
                FightSlot.Diag => (ring, E + c + diag - ring / 2f, E + c + diag - ring / 2f),
                FightSlot.Up => (ring, E + c - ring / 2f, E + c + rad - ring / 2f),
                FightSlot.EdgeUp => (extra, E + c - extra / 2f, E + c + rad + ring / 2f + gap),
                FightSlot.EdgeLeft => (extra, E + c + rad + ring / 2f + gap, E + c - extra / 2f),
                _ => (main, E, E)
            };
            e.style.position = Position.Absolute;
            SetEdge(e, !FightControls.MovementRight, offset);
            e.style.bottom = bottom; e.style.top = StyleKeyword.Auto;
            e.style.marginLeft = e.style.marginRight = e.style.marginTop = e.style.marginBottom = 0;
            Square(e, size);
            e.style.borderLeftWidth = e.style.borderRightWidth = e.style.borderTopWidth = 2f;
            float css = size / unit;
            e.style.borderBottomWidth = (css >= 60f ? 5f : 4f) * unit;
            var label = e.Q<Label>();
            if (label != null)
            {
                // As in the web view; the smallest keys (44 px) keep "Aufheben" whole without the label's own padding.
                bool small = css <= FightControls.Extra + 0.5f;
                label.style.fontSize = (css >= 60f ? 11f : small ? 7.5f : 9f) * unit;
                label.style.marginTop = label.style.marginBottom = label.style.marginLeft = label.style.marginRight = 0;
                label.style.paddingLeft = label.style.paddingRight = 0;
                label.style.letterSpacing = small ? -0.2f * unit : 0f;
            }
            var icon = e.Q(className: "gsg-action__icon");
            if (icon != null) { icon.style.width = size * 0.42f; icon.style.height = size * 0.36f; }
        }

        public static void SetEdge(VisualElement e, bool right, float offset)
        {
            if (right) { e.style.left = StyleKeyword.Auto; e.style.right = offset; }
            else { e.style.right = StyleKeyword.Auto; e.style.left = offset; }
        }

        static void Square(VisualElement e, float size)
        {
            e.style.width = size; e.style.height = size;
            e.style.borderTopLeftRadius = e.style.borderTopRightRadius = e.style.borderBottomLeftRadius = e.style.borderBottomRightRadius = size / 2f;
        }

        /// <summary>Direction keys: the finger's place around the cross's centre picks one of eight directions.</summary>
        void DpadAt(Finger finger, Vector2 p)
        {
            var box = dpad.worldBound;
            finger.direction = FightControls.DpadVector(p - box.center, box.width / 2f);
            CombineDirections();
        }

        // Two thumbs can press separate arms. Opposite directions cancel only their own axis.
        void CombineDirections()
        {
            bool left = false, right = false, up = false, down = false;
            foreach (var f in fingers.Values)
            {
                if (f.role != "dpad") continue;
                left |= f.direction.x < 0; right |= f.direction.x > 0;
                up |= f.direction.y < 0; down |= f.direction.y > 0;
            }
            var axes = new Vector2((right ? 1 : 0) - (left ? 1 : 0), (down ? 1 : 0) - (up ? 1 : 0));
            var v = FightControls.DpadVector(axes, 1f);
            Stick = new Vector2(v.x, -v.y);
            LightArms(v);
        }

        /// <summary>Lights the arms of the current direction (a diagonal lights two).</summary>
        void LightArms(Vector2 v)
        {
            if (dpad == null || v == lit) return;
            lit = v;
            for (int i = 0; i < 4; i++)
            {
                bool on = (ArmDirs[i].x != 0f && Mathf.Sign(v.x) == ArmDirs[i].x && v.x != 0f) || (ArmDirs[i].y != 0f && Mathf.Sign(v.y) == ArmDirs[i].y && v.y != 0f);
                if (arms[i].ClassListContains("is-on") == on) continue;
                arms[i].EnableInClassList("is-on", on);
                arms[i].MarkDirtyRepaint();
            }
        }

        static void DrawArm(MeshGenerationContext ctx, VisualElement arm, Vector2 dir)
        {
            var r = arm.contentRect;
            var p = ctx.painter2D;
            p.fillColor = arm.ClassListContains("is-on") ? Palette.Ink : Palette.WithAlpha(Palette.Paper, 0.85f);
            var c = r.center; float s = Mathf.Min(r.width, r.height) * 0.2f;
            var n = new Vector2(-dir.y, dir.x);
            p.BeginPath(); p.MoveTo(c + dir * s); p.LineTo(c - dir * s * 0.6f + n * s); p.LineTo(c - dir * s * 0.6f - n * s); p.ClosePath(); p.Fill();
        }

        // ---- icons ---------------------------------------------------------------------------

        static void DrawIcon(MeshGenerationContext ctx, Icon icon, Rect r, Color? tint = null)
        {
            var p = ctx.painter2D;
            var c = tint ?? Palette.Ink;
            p.strokeColor = c; p.fillColor = c; p.lineWidth = Mathf.Max(3f, r.width * 0.12f);
            p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
            float w = r.width, h = r.height, x = r.x, y = r.y;
            Vector2 P(float u, float v) => new Vector2(x + u * w, y + v * h);
            void Arrow(Vector2 from, Vector2 to, float head)
            {
                p.BeginPath(); p.MoveTo(from); p.LineTo(to); p.Stroke();
                var d = (to - from).normalized; var n = new Vector2(-d.y, d.x);
                p.BeginPath(); p.MoveTo(to - d * head + n * head * 0.8f); p.LineTo(to); p.LineTo(to - d * head - n * head * 0.8f); p.Stroke();
            }
            switch (icon)
            {
                case Icon.Jump:
                    p.BeginPath(); p.MoveTo(P(0.2f, 0.08f)); p.LineTo(P(0.8f, 0.08f)); p.Stroke();
                    Arrow(P(0.5f, 0.95f), P(0.5f, 0.28f), h * 0.3f); break;
                case Icon.Dive:
                    Arrow(P(0.15f, 0.85f), P(0.85f, 0.25f), h * 0.32f); break;
                case Icon.Duck:
                    p.BeginPath(); p.MoveTo(P(0.2f, 0.92f)); p.LineTo(P(0.8f, 0.92f)); p.Stroke();
                    Arrow(P(0.5f, 0.05f), P(0.5f, 0.72f), h * 0.3f); break;
                case Icon.Grab:
                    p.BeginPath(); p.Arc(P(0.5f, 0.5f), Mathf.Min(w, h) * 0.38f, 0f, 360f); p.Stroke();
                    p.BeginPath(); p.Arc(P(0.5f, 0.5f), Mathf.Min(w, h) * 0.14f, 0f, 360f); p.Fill(); break;
                case Icon.Aim:
                    p.BeginPath(); p.Arc(P(0.5f, 0.5f), Mathf.Min(w, h) * 0.3f, 0f, 360f); p.Stroke();
                    p.BeginPath(); p.MoveTo(P(0.5f, 0.04f)); p.LineTo(P(0.5f, 0.96f)); p.Stroke();
                    p.BeginPath(); p.MoveTo(P(0.11f, 0.5f)); p.LineTo(P(0.89f, 0.5f)); p.Stroke(); break;
                case Icon.Shove:
                    p.BeginPath(); p.MoveTo(P(0.18f, 0.15f)); p.LineTo(P(0.5f, 0.5f)); p.LineTo(P(0.18f, 0.85f)); p.Stroke();
                    p.BeginPath(); p.MoveTo(P(0.5f, 0.15f)); p.LineTo(P(0.82f, 0.5f)); p.LineTo(P(0.5f, 0.85f)); p.Stroke(); break;
                case Icon.Pause:
                    p.BeginPath(); p.MoveTo(P(0.3f, 0.12f)); p.LineTo(P(0.3f, 0.88f)); p.Stroke();
                    p.BeginPath(); p.MoveTo(P(0.7f, 0.12f)); p.LineTo(P(0.7f, 0.88f)); p.Stroke(); break;
                case Icon.Left:
                    Arrow(P(0.85f, 0.5f), P(0.15f, 0.5f), h * 0.34f); break;
                case Icon.Right:
                    Arrow(P(0.15f, 0.5f), P(0.85f, 0.5f), h * 0.34f); break;
                case Icon.Turn:
                {
                    var mid = P(0.5f, 0.55f); float R = Mathf.Min(w, h) * 0.36f;
                    p.BeginPath(); p.Arc(mid, R, -60f, 200f); p.Stroke();
                    var tip = mid + new Vector2(Mathf.Cos(-60f * Mathf.Deg2Rad), Mathf.Sin(-60f * Mathf.Deg2Rad)) * R;
                    p.BeginPath(); p.MoveTo(tip + new Vector2(-R * 0.55f, -R * 0.1f)); p.LineTo(tip); p.LineTo(tip + new Vector2(R * 0.05f, R * 0.55f)); p.Stroke();
                    break;
                }
                case Icon.Play:
                    p.BeginPath(); p.MoveTo(P(0.25f, 0.1f)); p.LineTo(P(0.85f, 0.5f)); p.LineTo(P(0.25f, 0.9f)); p.ClosePath(); p.Fill(); break;
                case Icon.Fist:
                    // Knuckles over a closed hand, thumb across.
                    p.BeginPath(); p.MoveTo(P(0.22f, 0.42f)); p.LineTo(P(0.22f, 0.78f)); p.LineTo(P(0.72f, 0.78f)); p.LineTo(P(0.82f, 0.6f)); p.LineTo(P(0.82f, 0.3f)); p.Stroke();
                    for (int k = 0; k < 3; k++) { p.BeginPath(); p.Arc(P(0.32f + k * 0.2f, 0.32f), w * 0.1f, 180f, 360f); p.Stroke(); }
                    p.BeginPath(); p.MoveTo(P(0.22f, 0.5f)); p.LineTo(P(0.55f, 0.5f)); p.Stroke(); break;
                case Icon.Kick:
                    // A leg kicking forward with the foot raised.
                    p.BeginPath(); p.MoveTo(P(0.3f, 0.08f)); p.LineTo(P(0.3f, 0.52f)); p.LineTo(P(0.82f, 0.36f)); p.Stroke();
                    p.BeginPath(); p.MoveTo(P(0.82f, 0.36f)); p.LineTo(P(0.9f, 0.2f)); p.Stroke();
                    p.BeginPath(); p.MoveTo(P(0.3f, 0.52f)); p.LineTo(P(0.2f, 0.92f)); p.Stroke(); break;
                case Icon.Shield:
                    p.BeginPath(); p.MoveTo(P(0.5f, 0.06f)); p.LineTo(P(0.86f, 0.2f)); p.LineTo(P(0.86f, 0.5f));
                    p.BezierCurveTo(P(0.86f, 0.74f), P(0.68f, 0.86f), P(0.5f, 0.96f)); p.BezierCurveTo(P(0.32f, 0.86f), P(0.14f, 0.74f), P(0.14f, 0.5f));
                    p.LineTo(P(0.14f, 0.2f)); p.ClosePath(); p.Fill(); break;
                case Icon.Spark:
                    p.BeginPath(); p.MoveTo(P(0.5f, 0.04f)); p.LineTo(P(0.6f, 0.4f)); p.LineTo(P(0.96f, 0.5f)); p.LineTo(P(0.6f, 0.6f));
                    p.LineTo(P(0.5f, 0.96f)); p.LineTo(P(0.4f, 0.6f)); p.LineTo(P(0.04f, 0.5f)); p.LineTo(P(0.4f, 0.4f)); p.ClosePath(); p.Fill(); break;
                case Icon.Flame:
                    p.BeginPath(); p.MoveTo(P(0.5f, 0.04f)); p.BezierCurveTo(P(0.6f, 0.3f), P(0.86f, 0.42f), P(0.86f, 0.64f));
                    p.BezierCurveTo(P(0.86f, 0.86f), P(0.7f, 0.96f), P(0.5f, 0.96f)); p.BezierCurveTo(P(0.3f, 0.96f), P(0.14f, 0.86f), P(0.14f, 0.64f));
                    p.BezierCurveTo(P(0.14f, 0.48f), P(0.26f, 0.38f), P(0.34f, 0.3f)); p.BezierCurveTo(P(0.36f, 0.44f), P(0.42f, 0.5f), P(0.48f, 0.52f));
                    p.BezierCurveTo(P(0.44f, 0.34f), P(0.46f, 0.18f), P(0.5f, 0.04f)); p.ClosePath(); p.Fill(); break;
            }
        }
    }
}

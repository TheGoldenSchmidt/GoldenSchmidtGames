using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>
    /// HUD parts shared by both racing games in the island-world materials: glass for status, gold for what
    /// counts now. Works on the phone panel (held sideways) and on the 960 × 540 frame of the console.
    /// </summary>
    public static class RaceUi
    {
        static Font title, text;
        public static Font Title => title ? title : title = Resources.Load<Font>("GSG/Fonts/LilitaOne-Regular");
        public static Font Body => text ? text : text = Resources.Load<Font>("GSG/Fonts/Lexend-SemiBold");

        public static VisualElement Layer(VisualElement parent, float left = 0f, float width = 100f, float top = 0f, float height = 100f)
        {
            var e = new VisualElement { pickingMode = PickingMode.Ignore };
            e.style.position = Position.Absolute;
            e.style.left = Length.Percent(left); e.style.width = Length.Percent(width); e.style.top = Length.Percent(top); e.style.height = Length.Percent(height);
            parent.Add(e);
            return e;
        }

        public static VisualElement Box(VisualElement parent, float width = -1f, float height = -1f)
        {
            var e = new VisualElement { pickingMode = PickingMode.Ignore };
            if (width >= 0f) e.style.width = width;
            if (height >= 0f) e.style.height = height;
            parent?.Add(e);
            return e;
        }

        public static T At<T>(this T e, float? left = null, float? top = null, float? right = null, float? bottom = null) where T : VisualElement
        {
            e.style.position = Position.Absolute;
            if (left.HasValue) e.style.left = left.Value;
            if (top.HasValue) e.style.top = top.Value;
            if (right.HasValue) e.style.right = right.Value;
            if (bottom.HasValue) e.style.bottom = bottom.Value;
            return e;
        }

        /// <summary>Glass plate for status values.</summary>
        public static T Glass<T>(this T e, float radius = 14f, float border = 2f) where T : VisualElement
        {
            e.style.backgroundColor = new Color(0.12f, 0.11f, 0.33f, 0.8f);
            return e.Edge(Palette.WithAlpha(Palette.Paper, 0.35f), radius, border);
        }

        public static T Edge<T>(this T e, Color color, float radius, float border) where T : VisualElement
        {
            e.style.borderTopLeftRadius = e.style.borderTopRightRadius = e.style.borderBottomLeftRadius = e.style.borderBottomRightRadius = radius;
            e.style.borderTopWidth = e.style.borderBottomWidth = e.style.borderLeftWidth = e.style.borderRightWidth = border;
            e.style.borderTopColor = e.style.borderBottomColor = e.style.borderLeftColor = e.style.borderRightColor = color;
            return e;
        }

        public static T Pad<T>(this T e, float x, float y) where T : VisualElement
        {
            e.style.paddingLeft = e.style.paddingRight = x; e.style.paddingTop = e.style.paddingBottom = y;
            return e;
        }

        public static Label Label(VisualElement parent, string value, float size, Color color, bool heading = false, TextAnchor align = TextAnchor.MiddleCenter, float ink = 0f)
        {
            var l = new Label(value) { pickingMode = PickingMode.Ignore };
            var font = heading ? Title : Body;
            if (font) l.style.unityFont = font;
            l.style.unityFontDefinition = StyleKeyword.None;
            l.style.fontSize = size; l.style.color = color; l.style.unityTextAlign = align;
            l.style.marginLeft = l.style.marginRight = l.style.marginTop = l.style.marginBottom = 0f;
            l.style.paddingLeft = l.style.paddingRight = l.style.paddingTop = l.style.paddingBottom = 0f;
            l.style.whiteSpace = WhiteSpace.NoWrap;
            if (ink > 0f) { l.style.unityTextOutlineWidth = ink; l.style.unityTextOutlineColor = Palette.Ink; }
            parent.Add(l);
            return l;
        }

        public static void Set(this Label l, string value) { if (l.text != value) l.text = value; }
        public static void Show(this VisualElement e, bool on) => e.style.display = on ? DisplayStyle.Flex : DisplayStyle.None;

        /// <summary>0:35.10 or, with <paramref name="fine"/>, 0:35.103.</summary>
        public static string Time(float seconds, bool fine = false)
        {
            int ms = Mathf.RoundToInt(seconds * 1000f), m = ms / 60000, s = ms / 1000 % 60, rest = ms % 1000;
            return fine ? $"{m}:{s:00}.{rest:000}" : $"{m}:{s:00}.{rest / 10:00}";
        }

        public static uint Rgb(Color c) { Color32 b = c; return (uint)(b.r << 16 | b.g << 8 | b.b); }
        public static string Delta(float seconds) => (seconds < 0f ? "−" : "+") + Mathf.Abs(seconds).ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);

        /// <summary>A line of text that pops in and fades by itself; call <see cref="Tick"/> every frame.</summary>
        public sealed class Pop
        {
            readonly Label label; float age = 99f, stay;
            public Pop(VisualElement parent, float size, float ink = 2f) { label = Label(parent, "", size, Palette.Paper, true, TextAnchor.MiddleCenter, ink); label.style.opacity = 0f; }
            public VisualElement Element => label;
            public void Say(string text, Color color, float seconds = 1.2f) { label.text = text; label.style.color = color; age = 0f; stay = seconds; }
            public void Tick(float dt)
            {
                if (age > stay + 0.4f) return;
                age += dt;
                float grow = Fx.Reduced ? 1f : Mathf.LerpUnclamped(0.5f, 1f, Ease.OutBack(Mathf.Clamp01(age / 0.22f)));
                label.style.scale = new Scale(Vector3.one * grow);
                label.style.opacity = Mathf.Clamp01(age / 0.08f) * Mathf.Clamp01((stay + 0.35f - age) / 0.3f);
            }
        }
    }
}

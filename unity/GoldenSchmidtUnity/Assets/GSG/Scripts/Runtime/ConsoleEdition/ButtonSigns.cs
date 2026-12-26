using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.ConsoleEdition
{
    /// <summary>
    /// Draws a hint with its buttons (<see cref="Sign"/>): the four face buttons in their colours, shoulder buttons,
    /// stick and directional pad, arrows for directions on any device, keys of the keyboard as caps. Vectors only, sharp on every screen.
    /// </summary>
    public static class ButtonSigns
    {
        static readonly Color Triangle = Palette.Rune, Circle = Palette.Hex("#ff6b6b"), Cross = Palette.Hex("#8fb8ff"), Square = Palette.Door;

        /// <summary>One line per '\n'; <paramref name="left"/>: lines start at the left instead of the middle.</summary>
        public static VisualElement Line(VisualElement parent, string text, float size, Color color, bool left = false)
        {
            var box = new VisualElement { pickingMode = PickingMode.Ignore };
            box.style.flexShrink = 0;
            box.style.alignItems = left ? Align.FlexStart : Align.Center;
            foreach (string line in text.Split('\n'))
            {
                var row = new VisualElement { pickingMode = PickingMode.Ignore };
                row.style.flexDirection = FlexDirection.Row; row.style.alignItems = Align.Center;
                box.Add(row);
                foreach (var (sign, words) in Sign.Split(line))
                    if (sign == '\0') Words(row, words, size, color); else Button(row, sign, words, size);
            }
            parent.Add(box);
            return box;
        }

        // Spaces next to a button become a margin: a label drops them at its edges.
        static void Words(VisualElement row, string words, float size, Color color)
        {
            int before = words.Length - words.TrimStart().Length, after = words.Length - words.TrimEnd().Length;
            if (before == words.Length) after = 0;
            var label = Letters(row, words.Trim(), size, color); label.style.whiteSpace = WhiteSpace.Pre;
            label.style.marginLeft = before * size * .3f; label.style.marginRight = after * size * .3f;
        }

        static Label Letters(VisualElement parent, string text, float size, Color color)
        {
            var label = new Label(text) { pickingMode = PickingMode.Ignore };
            label.style.fontSize = size; label.style.color = color; label.style.flexShrink = 0;
            label.style.unityTextAlign = TextAnchor.MiddleCenter;
            label.style.paddingTop = label.style.paddingBottom = label.style.paddingLeft = label.style.paddingRight = 0;
            label.style.marginTop = label.style.marginBottom = label.style.marginLeft = label.style.marginRight = 0;
            parent.Add(label);
            return label;
        }

        static void Button(VisualElement row, char sign, string key, float size)
        {
            var box = new VisualElement { pickingMode = PickingMode.Ignore };
            var s = box.style;
            s.flexShrink = 0; s.alignItems = Align.Center; s.justifyContent = Justify.Center;
            s.marginLeft = s.marginRight = size * .08f;
            float side = Mathf.Round(size * 1.5f);
            s.height = side; s.minWidth = side;
            row.Add(box);
            string face = sign.ToString();
            if (Sign.IsCap(sign))
            {
                s.height = Mathf.Round(size * 1.4f);
                s.paddingLeft = s.paddingRight = size * .35f;
                Frame(s, Palette.Ink, Palette.WithAlpha(Palette.Paper, .8f), size * .32f, size * .32f, 1.5f);
                s.borderBottomWidth = Mathf.Max(2.5f, size * .18f);
                Letters(box, key, size * .82f, Palette.Paper);
            }
            else if (face is Sign.L1 or Sign.R1 or Sign.L2 or Sign.R2 or Sign.Options)
            {
                // Bumpers are flat, triggers arched; the options button is a pill with three strokes.
                bool trigger = face is Sign.L2 or Sign.R2, options = face == Sign.Options;
                s.width = side * 1.2f; s.height = Mathf.Round(size * (options ? 1f : trigger ? 1.45f : 1.25f));
                Frame(s, Palette.Paper, Palette.Ink, size * (options ? .5f : trigger ? .62f : .38f), size * (options ? .5f : .2f), 1f);
                if (options) box.generateVisualContent += ctx => Strokes(ctx, box.contentRect);
                else Letters(box, face switch { Sign.L1 => "L1", Sign.R1 => "R1", Sign.L2 => "L2", _ => "R2" }, size * .84f, Palette.Ink);
            }
            else box.generateVisualContent += ctx => Draw(ctx, box.contentRect, face);
        }

        static void Frame(IStyle s, Color fill, Color edge, float top, float bottom, float width)
        {
            s.backgroundColor = fill;
            s.borderTopLeftRadius = s.borderTopRightRadius = top; s.borderBottomLeftRadius = s.borderBottomRightRadius = bottom;
            s.borderTopWidth = s.borderBottomWidth = s.borderLeftWidth = s.borderRightWidth = width;
            s.borderTopColor = s.borderBottomColor = s.borderLeftColor = s.borderRightColor = edge;
        }

        static void Strokes(MeshGenerationContext ctx, Rect r)
        {
            var p = ctx.painter2D; float w = r.width * .24f, gap = r.height * .24f;
            p.strokeColor = Palette.Ink; p.lineWidth = Mathf.Max(1.4f, r.height * .11f); p.lineCap = LineCap.Round;
            for (int i = -1; i <= 1; i++) { p.BeginPath(); p.MoveTo(r.center + new Vector2(-w, i * gap)); p.LineTo(r.center + new Vector2(w, i * gap)); p.Stroke(); }
        }

        static void Draw(MeshGenerationContext ctx, Rect r, string face)
        {
            var p = ctx.painter2D; float R = Mathf.Min(r.width, r.height) / 2f - .5f; var c = r.center;
            Vector2 P(float x, float y) => c + new Vector2(x, y) * R;
            void Path(bool close, params float[] xy)
            {
                p.BeginPath(); p.MoveTo(P(xy[0], xy[1]));
                for (int i = 2; i < xy.Length; i += 2) p.LineTo(P(xy[i], xy[i + 1]));
                if (close) p.ClosePath();
                p.Stroke();
            }
            void Disc(float x, float y, float radius, Color fill) { p.fillColor = fill; p.BeginPath(); p.Arc(P(x, y), radius * R, 0f, 360f); p.Fill(); }
            p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
            if (face == Sign.Pad)
            {
                p.fillColor = Palette.Paper; p.BeginPath();
                float[] xy = { -.32f, -.95f, .32f, -.95f, .32f, -.32f, .95f, -.32f, .95f, .32f, .32f, .32f, .32f, .95f, -.32f, .95f, -.32f, .32f, -.95f, .32f, -.95f, -.32f, -.32f, -.32f };
                p.MoveTo(P(xy[0], xy[1]));
                for (int i = 2; i < xy.Length; i += 2) p.LineTo(P(xy[i], xy[i + 1]));
                p.ClosePath(); p.Fill();
                Disc(0f, 0f, .16f, Palette.Ink);
                return;
            }
            Disc(0f, 0f, 1f, Palette.Ink);
            p.lineWidth = Mathf.Max(1f, R * .1f); p.strokeColor = Palette.WithAlpha(Palette.Paper, .7f);
            p.BeginPath(); p.Arc(c, R * .94f, 0f, 360f); p.Stroke();
            if (face == Sign.Stick) { Disc(0f, 0f, .58f, Palette.Paper); Disc(0f, 0f, .34f, Palette.Stone2); return; }
            if (face is Sign.Sides or Sign.UpDown)
            {
                p.fillColor = Palette.Paper;
                foreach (int way in new[] { -1, 1 })
                {
                    Vector2 At(float along, float across) => face == Sign.Sides ? P(along * way, across) : P(across, along * way);
                    p.BeginPath(); p.MoveTo(At(.7f, 0f)); p.LineTo(At(.2f, .38f)); p.LineTo(At(.2f, -.38f)); p.ClosePath(); p.Fill();
                }
                return;
            }
            p.lineWidth = Mathf.Max(1.6f, R * .2f);
            switch (face)
            {
                case Sign.Cross: p.strokeColor = Cross; Path(false, -.4f, -.4f, .4f, .4f); Path(false, .4f, -.4f, -.4f, .4f); break;
                case Sign.Circle: p.strokeColor = Circle; p.BeginPath(); p.Arc(c, R * .46f, 0f, 360f); p.Stroke(); break;
                case Sign.Square: p.strokeColor = Square; Path(true, -.4f, -.4f, .4f, -.4f, .4f, .4f, -.4f, .4f); break;
                case Sign.Triangle: p.strokeColor = Triangle; Path(true, 0f, -.54f, .5f, .32f, -.5f, .32f); break;
            }
        }
    }
}

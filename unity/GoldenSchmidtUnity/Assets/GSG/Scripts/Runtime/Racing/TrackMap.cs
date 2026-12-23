using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>A track from above for the choice of tracks. The big parts have their own colour.</summary>
    public static class TrackMap
    {
        public static Color Tint(Part part) => part switch
        {
            Part.Loop or Part.Roll => Palette.Accent, Part.Magnet => Palette.Hold, Part.Jump or Part.Cannon or Part.Glider => Palette.Rune,
            Part.EngineOff => Palette.PartEngine, Part.SlowMotion => Palette.PartSlow, Part.Cockpit => Palette.Door, _ => Palette.Paper
        };

        /// <param name="side">Room to keep free on the left and right, for buttons on the map.</param>
        public static VisualElement Create(VisualElement parent, float width, float height, System.Func<RaceTrack> track, System.Func<float> side = null)
        {
            var e = RaceUi.Box(parent, width, height);
            e.generateVisualContent += ctx => { var t = track(); var r = e.contentRect; float free = side?.Invoke() ?? 0f; if (t != null) Draw(ctx.painter2D, t, new Rect(r.x + free, r.y, r.width - 2f * free, r.height), 9f); };
            return e;
        }

        public static void Draw(Painter2D p, RaceTrack track, Rect r, float margin, float thick = 4.5f)
        {
            int n = track.Count; float best = 0f, cos = 1f, sin = 0f; Vector2 centre = default;
            // The track turns until it fills the picture best.
            for (int k = 0; k < 18; k++)
            {
                float c = Mathf.Cos(k * Mathf.PI / 18f), d = Mathf.Sin(k * Mathf.PI / 18f), minX = float.MaxValue, minY = float.MaxValue, maxX = float.MinValue, maxY = float.MinValue;
                for (int i = 0; i < n; i += 5)
                {
                    var o = track.samples[i].pos; float x = o.X * c - o.Z * d, y = -(o.X * d + o.Z * c);
                    minX = Mathf.Min(minX, x); maxX = Mathf.Max(maxX, x); minY = Mathf.Min(minY, y); maxY = Mathf.Max(maxY, y);
                }
                float fit = Mathf.Min((r.width - 2f * margin) / Mathf.Max(1f, maxX - minX), (r.height - 2f * margin) / Mathf.Max(1f, maxY - minY));
                if (fit <= best) continue;
                best = fit; cos = c; sin = d; centre = new Vector2(minX + maxX, minY + maxY) / 2f;
            }
            Vector2 At(int i) { var o = track.samples[i % n].pos; return r.center + (new Vector2(o.X * cos - o.Z * sin, -(o.X * sin + o.Z * cos)) - centre) * best; }
            void Line(int from, int to, float width, Color color)
            {
                p.lineWidth = width; p.strokeColor = color; p.BeginPath(); p.MoveTo(At(from));
                for (int i = from + 6; i < to; i += 6) p.LineTo(At(i));
                p.LineTo(At(to)); p.Stroke();
            }
            p.lineJoin = LineJoin.Round; p.lineCap = LineCap.Round;
            int last = track.closed ? n : n - 1, first = track.closed ? 0 : track.Index(track.start), end = track.closed ? last : track.Index(track.finish);
            Line(first, end, thick + 3.5f, Palette.Ink); Line(first, end, thick, Palette.Paper);
            foreach (var x in track.stretches)
            {
                var c = Tint(x.part);
                if (c == Palette.Paper) continue;
                int a = (int)(x.s / track.ds); Line(a, a + Mathf.Max(2, (int)(x.length / track.ds)), thick, c);
            }
            var start = At(track.Index(track.start)); p.fillColor = Palette.Player(0); p.strokeColor = Palette.Ink; p.lineWidth = 2f;
            p.BeginPath(); p.Arc(start, thick * 0.95f, 0f, 360f); p.Fill(); p.Stroke();
            if (track.closed) return;
            p.fillColor = Palette.TileSafe; p.BeginPath(); p.Arc(At(end), thick * 0.95f, 0f, 360f); p.Fill(); p.Stroke();
        }
    }
}

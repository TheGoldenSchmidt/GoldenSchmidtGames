using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>A track from above, for the choice of tracks and the map during the race. The big parts have their own colour.</summary>
    public static class TrackMap
    {
        public static Color Tint(Part part) => part switch
        {
            Part.Loop or Part.Roll => Palette.Accent, Part.Magnet => Palette.Hold, Part.Jump or Part.Cannon or Part.Glider => Palette.Rune,
            Part.EngineOff => Palette.PartEngine, Part.SlowMotion => Palette.PartSlow, Part.Cockpit => Palette.Door, _ => Palette.Paper
        };

        public static VisualElement Create(VisualElement parent, float width, float height, System.Func<RaceTrack> track)
        {
            var e = RaceUi.Box(parent, width, height);
            e.generateVisualContent += ctx => { var t = track(); if (t != null) Draw(ctx.painter2D, t, e.contentRect, 9f); };
            return e;
        }

        public static void Draw(Painter2D p, RaceTrack track, Rect r, float margin, float thick = 4.5f)
        {
            float minX = float.MaxValue, minZ = float.MaxValue, maxX = float.MinValue, maxZ = float.MinValue; int n = track.Count;
            foreach (var o in track.samples) { minX = Mathf.Min(minX, o.pos.X); maxX = Mathf.Max(maxX, o.pos.X); minZ = Mathf.Min(minZ, o.pos.Z); maxZ = Mathf.Max(maxZ, o.pos.Z); }
            float w = Mathf.Max(1f, maxX - minX), h = Mathf.Max(1f, maxZ - minZ);
            // Long tracks lie down in a wide picture.
            bool turn = (w > h) != (r.width > r.height);
            float scale = Mathf.Min((r.width - 2f * margin) / (turn ? h : w), (r.height - 2f * margin) / (turn ? w : h));
            Vector2 At(int i)
            {
                var o = track.samples[i % n].pos; float x = o.X - (minX + maxX) / 2f, z = o.Z - (minZ + maxZ) / 2f;
                return r.center + (turn ? new Vector2(z, x) : new Vector2(x, -z)) * scale;
            }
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

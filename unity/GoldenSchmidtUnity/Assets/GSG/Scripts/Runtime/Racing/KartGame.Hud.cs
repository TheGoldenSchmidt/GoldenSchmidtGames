using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    public partial class KartGame
    {
        readonly List<KartHud> huds = new();
        VisualElement face, map;
        Vector2 mapMin; float mapScale;

        void BuildHud()
        {
            face = RaceUi.Layer(OnTV ? console.FightLayer : hud.Root);
            face.name = "rennen";
            if (!OnTV) face.SendToBack();
            for (int i = 0; i < humans; i++) huds.Add(new KartHud(sim, sim.karts[i], RaceUi.Layer(face, humans == 1 ? 0f : i * 50f, humans == 1 ? 100f : 50f), OnTV ? null : hud, humans > 1));
            if (humans > 1) { var line = RaceUi.Box(face, 6f).At(null, 0f, null, 0f); line.style.left = Length.Percent(50f); line.style.marginLeft = -3f; line.style.backgroundColor = Palette.Ink; }
            // Map: on the phone below the app's menu button, on the console in the free corner or in the middle.
            float size = OnTV ? 150f : 96f;
            map = RaceUi.Box(face, size, size);
            if (!OnTV) map.At(null, 62f, 12f); else if (humans == 1) map.At(null, null, 24f, 24f); else { map.At(null, null, null, 10f); map.style.left = Length.Percent(50f); map.style.marginLeft = -size / 2f; }
            float minX = float.MaxValue, minZ = float.MaxValue, maxX = float.MinValue, maxZ = float.MinValue;
            foreach (var o in track.samples) { minX = Mathf.Min(minX, o.pos.X); maxX = Mathf.Max(maxX, o.pos.X); minZ = Mathf.Min(minZ, o.pos.Z); maxZ = Mathf.Max(maxZ, o.pos.Z); }
            float span = Mathf.Max(maxX - minX, maxZ - minZ); mapScale = (size - 14f) / span; mapMin = new Vector2((minX + maxX - span) / 2f, (minZ + maxZ - span) / 2f);
            map.generateVisualContent += DrawMap;
            foreach (var h in huds) h.Tick(0f);
        }

        void DrawMap(MeshGenerationContext ctx)
        {
            var p = ctx.painter2D; float h = map.contentRect.height;
            Vector2 At(float x, float z) => new Vector2(7f + (x - mapMin.x) * mapScale, h - 7f - (z - mapMin.y) * mapScale);
            p.lineJoin = LineJoin.Round; p.lineCap = LineCap.Round;
            foreach (var (width, color) in new[] { (8f, Palette.Ink), (4.5f, Palette.Paper) })
            {
                p.lineWidth = width; p.strokeColor = color; p.BeginPath();
                for (int i = 0; i < track.Count; i += 8) { var o = track.samples[i].pos; if (i == 0) p.MoveTo(At(o.X, o.Z)); else p.LineTo(At(o.X, o.Z)); }
                p.ClosePath(); p.Stroke();
            }
            for (int i = sim.karts.Length - 1; i >= 0; i--)
            {
                var o = sim.karts[i].body.pos; bool own = i < humans;
                p.fillColor = seats[i].Color; p.strokeColor = own ? Palette.Paper : Palette.Ink; p.lineWidth = own ? 2.5f : 1.5f;
                p.BeginPath(); p.Arc(At(o.X, o.Z), own ? 6.5f : 4.5f, 0f, 360f); p.Fill(); p.Stroke();
            }
        }

        void Announce(string text, Color color, float seconds) { foreach (var h in huds) h.Say(text, color, seconds); }

        void TickHud(float dt)
        {
            bool title = !OnTV && phase == Phase.Title;
            face.Show(!title && !resultShown && (OnTV || !hud.HasOverlay));
            foreach (var h in huds) h.Tick(Time.unscaledDeltaTime);
            map.MarkDirtyRepaint();
            if (!OnTV) SetTimer(Mathf.Clamp01(sim.karts[0].way / (sim.laps * track.Length)));
        }
    }
}

using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>Names above the vehicles of friends, as long as they are near and in view.</summary>
    public sealed class RaceNames
    {
        const float Far = 60f;
        readonly VisualElement layer; readonly Dictionary<Seat, (VisualElement box, Transform at)> tags = new();

        public RaceNames(VisualElement root) { layer = RaceUi.Layer(root); layer.name = "namen"; layer.SendToBack(); }

        public void Add(Seat seat, Transform at)
        {
            var box = RaceUi.Box(layer).Edge(Palette.Ink, 9f, 2f).Pad(7f, 1f); box.style.position = Position.Absolute; box.style.left = 0f; box.style.top = 0f;
            box.style.backgroundColor = seat.Color; box.style.translate = new Translate(Length.Percent(-50f), Length.Percent(-100f)); box.Show(false);
            RaceUi.Label(box, seat.name, 13f, Palette.Ink);
            tags[seat] = (box, at);
        }

        public void Tick(Camera cam, float height, bool visible)
        {
            var panel = layer.panel;
            foreach (var (box, at) in tags.Values)
            {
                var top = at.position + at.up * height; var seen = cam.WorldToViewportPoint(top);
                bool on = visible && panel != null && at.gameObject.activeInHierarchy && seen.z is > 3f and < Far && seen.x is > 0f and < 1f && seen.y is > 0f and < 1f;
                box.Show(on);
                if (!on) continue;
                var place = RuntimePanelUtils.CameraTransformWorldToPanel(panel, top, cam);
                float size = Mathf.Lerp(1f, 0.65f, seen.z / Far);
                box.style.left = place.x; box.style.top = place.y; box.style.scale = new Scale(new Vector3(size, size, 1f)); box.style.opacity = Mathf.Clamp01((Far - seen.z) / 12f);
            }
        }
    }
}

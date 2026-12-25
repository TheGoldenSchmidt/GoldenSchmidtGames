using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>„Items" in the pause menu on the phone: every item with its picture and what it does. On the console: ConsoleView.Items.</summary>
    public static class KartCodex
    {
        public static void Open(Hud hud)
        {
            VisualElement page = null;
            page = hud.Panel(null, "Items", null, new List<(string, Hud.Tone, System.Action)> { ("Zurück", Hud.Tone.Gold, () => hud.Close(page)) });
            page.name = "item-uebersicht";
            var sheet = page.Q(className: "gsg-panel"); var rows = page.Q("rows"); var buttons = page.Q(className: "gsg-buttons"); sheet.style.maxWidth = 780f;
            // Heading and way back share the first line, so ten items fit on a phone held sideways.
            var head = RaceUi.Box(null); head.style.flexDirection = FlexDirection.Row; head.style.justifyContent = Justify.SpaceBetween; head.style.alignItems = Align.Center;
            sheet.Insert(0, head); head.Add(sheet.Q<Label>()); head.Add(buttons); buttons.style.width = 150f; buttons.style.marginTop = 0f;
            var lines = new List<VisualElement>();
            for (var item = KartItem.Bellows; item <= KartItem.Dice; item++)
            {
                var what = item; var line = RaceUi.Box(rows, -1f, 42f).Edge(Color.clear, 10f, 0f).Pad(8f, 0f); lines.Add(line);
                line.style.flexDirection = FlexDirection.Row; line.style.alignItems = Align.Center; line.style.marginBottom = 4f; line.style.backgroundColor = Palette.WithAlpha(Palette.Ink, 0.07f);
                var icon = RaceUi.Box(line, 34f, 34f); icon.style.marginRight = 9f; icon.style.flexShrink = 0f; icon.generateVisualContent += ctx => KartIcons.Draw(ctx, what, icon.contentRect, 3);
                var words = RaceUi.Box(line); words.style.flexGrow = 1f; words.style.flexShrink = 1f; words.style.flexBasis = 0f;
                RaceUi.Label(words, KartIcons.Names[(int)what], 14f, Palette.Ink, true, TextAnchor.MiddleLeft);
                var effect = RaceUi.Label(words, KartIcons.Effects[(int)what], 11.5f, Palette.Ink, false, TextAnchor.MiddleLeft); effect.style.whiteSpace = WhiteSpace.Normal;
            }
            RaceUi.Label(sheet, KartIcons.Coins, 12f, Palette.Wall).style.whiteSpace = WhiteSpace.Normal;
            page.RegisterCallback<GeometryChangedEvent>(e => { foreach (var line in lines) line.style.width = Length.Percent(e.newRect.width > 640f ? 49.5f : 100f); });
        }
    }
}

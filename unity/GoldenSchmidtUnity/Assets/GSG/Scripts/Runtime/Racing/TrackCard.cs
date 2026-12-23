using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>
    /// Choice of the track on the title card of both games: arrows to leaf through, the track from above, its name
    /// and its parts. The last card is the random track with a dice and a number that can be typed in.
    /// </summary>
    public sealed class TrackCard
    {
        readonly Hud hud; readonly RaceChoice choice;
        readonly VisualElement map, tools; readonly Label name, line, parts;
        bool busy;
        /// <summary>A random track is being built and driven.</summary>
        public bool Busy => busy;

        public TrackCard(Hud hud, VisualElement panel, RaceChoice choice)
        {
            this.hud = hud; this.choice = choice;
            var row = RaceUi.Box(panel.Q("rows")); row.name = "strecke";
            row.style.flexDirection = FlexDirection.Row; row.style.alignItems = Align.Center; row.style.width = Length.Percent(100f); row.style.height = 98f;
            Round(row, "‹", 30f, () => Leaf(-1)).name = "strecke-zurueck";
            map = TrackMap.Create(row, 128f, 98f, () => choice.Ready && !busy ? choice.Current : null).Glass(14f, 0f);
            map.style.backgroundColor = Palette.Hex("#4b3f86"); map.style.marginLeft = map.style.marginRight = 8f; map.style.flexShrink = 0f;
            var text = RaceUi.Box(row); text.style.flexGrow = 1f; text.style.flexShrink = 1f; text.style.flexBasis = 0f;
            name = RaceUi.Label(text, "", 22f, Palette.Ink, true, TextAnchor.MiddleLeft); name.name = "strecke-name";
            line = RaceUi.Label(text, "", 12f, Palette.Wall, false, TextAnchor.MiddleLeft);
            parts = RaceUi.Label(text, "", 12f, Palette.Ink, false, TextAnchor.UpperLeft); parts.style.whiteSpace = WhiteSpace.Normal; parts.style.marginTop = 2f;
            tools = RaceUi.Box(row); tools.style.marginLeft = 6f;
            var dice = Round(tools, "", 0f, Roll); dice.name = "strecke-wuerfeln"; dice.style.marginBottom = 6f;
            var die = RaceUi.Box(dice, 28f, 28f); die.generateVisualContent += ctx => KartIcons.Die(ctx, die.contentRect, 5, Palette.Paper);
            Round(tools, "Nr.", 15f, Keypad).name = "strecke-nummer";
            Round(row, "›", 30f, () => Leaf(1)).name = "strecke-weiter";
            Fill();
        }

        VisualElement Round(VisualElement parent, string sign, float size, System.Action action)
        {
            var b = RaceUi.Box(parent); b.AddToClassList("gsg-round"); b.style.marginRight = 0f; b.style.flexShrink = 0f;
            if (sign != "") RaceUi.Label(b, sign, size, Palette.Paper, true);
            hud.Tap(b, () => { if (busy) return; Sfx.Play("click"); action(); });
            return b;
        }

        void Leaf(int by) { choice.Select(choice.Index + by); Build(); }
        void Roll() { choice.Dial(Random.Range(1, TrackGenerator.Numbers)); Build(); }

        /// <summary>Building and test driving a random track takes a moment: say so first, then do it.</summary>
        void Build()
        {
            if (choice.Ready) { Fill(); return; }
            busy = true; Fill();
            hud.StartCoroutine(Later());
        }

        IEnumerator Later()
        {
            yield return null; yield return null;
            var track = choice.Current; busy = false;
            Sfx.Play(track != null ? "chime" : "lose", 0.5f, 1.3f);
            Fill();
        }

        void Fill()
        {
            name.Set(choice.Name); tools.Show(choice.Random); map.MarkDirtyRepaint();
            if (busy || !choice.Ready) { line.Set($"Zufallsstrecke Nr. {choice.Number}"); parts.Set("Wird gebaut und Probe gefahren …"); return; }
            var t = choice.Current; string length = $"{t.Length / 1000f:0.0} km".Replace('.', ',') + (t.closed ? $" · {t.laps} Runden" : "");
            line.Set(choice.Random ? $"Nr. {choice.Number} · {length}" : $"Strecke {choice.Index + 1} von {choice.Fixed} · {length}");
            parts.Set(string.Join(" · ", TrackKit.Names(t, choice.Random ? 7 : 9)));
        }

        // ---- typing in a number ------------------------------------------------------------------

        void Keypad()
        {
            string typed = ""; VisualElement pad = null; Label shown = null;
            void Show() => shown.Set(typed == "" ? "Nummer" : typed);
            pad = hud.Panel("Zufallsstrecke", "Nummer eingeben", "Gleiche Nummer, gleiche Strecke. So fahrt ihr alle dieselbe.", new List<(string, Hud.Tone, System.Action)>
            {
                ("Abbrechen", Hud.Tone.Stone, () => hud.Close(pad)),
                ("Fertig", Hud.Tone.Gold, () => { hud.Close(pad); if (typed != "") { choice.Dial(int.Parse(typed)); Build(); } })
            });
            var rows = pad.Q("rows"); rows.style.alignItems = Align.Center; rows.style.justifyContent = Justify.Center;
            shown = RaceUi.Label(rows, "", 30f, Palette.Wall, true); shown.style.width = 130f;
            var keys = RaceUi.Box(rows, 356f); keys.style.flexDirection = FlexDirection.Row; keys.style.flexWrap = Wrap.Wrap;
            foreach (var key in new[] { "1", "2", "3", "4", "5", "‹", "6", "7", "8", "9", "0" })
            {
                var b = Round(keys, key, 22f, () => { if (key == "‹") typed = typed == "" ? "" : typed[..^1]; else if (typed.Length < 5) typed = (typed + key).TrimStart('0'); Show(); });
                b.style.width = 50f; b.style.marginRight = 8f; b.style.marginBottom = 6f;
            }
            Show();
        }
    }
}

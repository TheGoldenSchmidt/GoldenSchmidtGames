using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>
    /// Choice of the race on the title card of both games: a single race or a Grand Prix, the wanted length, and
    /// arrows to leaf through the tracks. The last card is the random track with a dice and a number that can be
    /// typed in; a Grand Prix shows its list of tracks and draws others with the dice.
    /// </summary>
    public sealed class TrackCard
    {
        readonly Hud hud; readonly RaceChoice choice;
        readonly VisualElement map, tools, number, list; readonly Label name, line, parts;
        readonly System.Collections.Generic.List<(VisualElement chip, Label text, System.Func<bool> on)> chips = new();
        bool busy;
        /// <summary>A random track is being built and driven.</summary>
        public bool Busy => busy;

        /// <param name="reload">Loads the scene again; the choice of the track stays.</param>
        public TrackCard(Hud hud, VisualElement panel, RaceChoice choice, System.Action reload)
        {
            this.hud = hud; this.choice = choice;
            var sheet = panel.Q(className: "gsg-panel"); var rows = panel.Q("rows"); sheet.style.maxWidth = 720f;
            // Held sideways the text stands on the left and the card on the right; upright everything is stacked.
            var both = RaceUi.Box(null); both.name = "strecke"; sheet.Insert(0, both);
            var words = RaceUi.Box(both); foreach (var l in sheet.Query<Label>().ToList()) if (l.parent == sheet) words.Add(l);
            var title = words.Q<Label>(className: "gsg-panel__title"); title.text = title.text.Replace("GoldenSchmidts ", "GoldenSchmidts\n");
            both.Add(rows); rows.style.flexDirection = FlexDirection.Column; rows.style.flexWrap = Wrap.NoWrap; rows.style.justifyContent = Justify.Center; rows.style.alignItems = Align.Stretch;
            panel.RegisterCallback<GeometryChangedEvent>(e =>
            {
                bool wide = e.newRect.width > 640f;
                both.style.flexDirection = wide ? FlexDirection.Row : FlexDirection.Column; both.style.alignItems = wide ? Align.Center : Align.Stretch;
                words.style.width = wide ? Length.Percent(37f) : Length.Percent(100f); rows.style.width = wide ? Length.Percent(63f) : Length.Percent(100f);
                rows.style.paddingLeft = wide ? 16f : 0f; rows.style.marginTop = wide ? 0f : 8f;
                // Phones held sideways (about 317 units high): a smaller map, a smaller title without the line above.
                bool low = wide && e.newRect.height < 385f; map.style.height = low ? 88f : 108f; words[0].Show(!low);
                words[1].style.fontSize = low ? 22f : StyleKeyword.Null; words[2].style.fontSize = low ? 12.5f : StyleKeyword.Null;
                foreach (var (chip, _, _) in chips) chip.style.height = low ? 40f : 44f;
            });
            var modes = new List<(string, System.Func<bool>, System.Action)> { ("Einzeln", () => !choice.Cup && choice.Versus == 0, () => choice.SetCup(false, choice.Races, RaceMemory.Luck())), ("Grand Prix", () => choice.Cup, () => choice.SetCup(true, choice.Races, RaceMemory.Luck())) };
            if (!choice.kart) modes.Insert(1, ("Versus", () => choice.Versus > 0, () => choice.SetVersus(2)));
            Chips(words, modes.ToArray()).style.marginTop = 8f;
            var sizes = new (string, System.Func<bool>, System.Action)[RaceChoice.SizeNames.Length];
            for (int i = 0; i < sizes.Length; i++) { int size = i - 1; sizes[i] = (RaceChoice.SizeNames[i], () => choice.Size == size, () => choice.Want(size, RaceMemory.Luck())); }
            var lengths = Chips(words, sizes); lengths.style.marginTop = 5f; lengths.style.marginBottom = 4f;
            if (SmallDriver.Offered)
            {
                // Developers know the rules: the row takes the place of the introduction.
                words.Q(className: "gsg-panel__text")?.Show(false);
                void Pick(bool small) { SmallDriver.Choose(small); busy = true; reload(); }
                Chips(words, ("Eigene Figur", () => !SmallDriver.On, () => Pick(false)), ("Kleiner Fahrer", () => SmallDriver.On, () => Pick(true)));
            }
            var row = RaceUi.Box(rows); row.style.flexDirection = FlexDirection.Row; row.style.alignItems = Align.Center;
            Round(row, "‹", 30f, () => Leaf(-1)).name = "strecke-zurueck";
            map = TrackMap.Create(row, -1f, 112f, () => choice.Ready && !busy && !choice.Cup ? choice.Current : null, () => choice.Random ? 50f : 0f).Glass(14f, 0f);
            map.style.backgroundColor = Palette.Hex("#4b3f86"); map.style.marginLeft = map.style.marginRight = 8f; map.style.flexGrow = 1f; map.style.flexShrink = 1f; map.style.flexBasis = 0f;
            Round(row, "›", 30f, () => Leaf(1)).name = "strecke-weiter";
            list = RaceUi.Layer(map); list.style.justifyContent = Justify.Center; list.Pad(12f, 4f); list.style.paddingLeft = 54f; // Room for the dice.
            // Dice and number lie on the corners of the map: the random card has both, the Grand Prix the dice.
            tools = RaceUi.Layer(map); tools.style.flexDirection = FlexDirection.Row; tools.style.justifyContent = Justify.SpaceBetween; tools.style.alignItems = Align.FlexEnd; tools.Pad(5f, 5f);
            var dice = Round(tools, "", 0f, Roll); dice.name = "strecke-wuerfeln"; var die = RaceUi.Box(dice, 28f, 28f); die.generateVisualContent += ctx => KartIcons.Die(ctx, die.contentRect, 5, Palette.Paper);
            number = Round(tools, "Nr.", 15f, Keypad); number.name = "strecke-nummer";
            name = RaceUi.Label(rows, "", 21f, Palette.Ink, true); name.name = "strecke-name"; name.style.marginTop = 4f;
            line = RaceUi.Label(rows, "", 12f, Palette.Wall);
            parts = RaceUi.Label(rows, "", 11.5f, Palette.Ink, false, TextAnchor.UpperCenter); parts.style.whiteSpace = WhiteSpace.Normal; parts.style.height = 31f; parts.style.marginTop = 1f;
            Fill();
        }

        /// <summary>A row of choices side by side; the chosen one is gold.</summary>
        VisualElement Chips(VisualElement parent, params (string text, System.Func<bool> on, System.Action pick)[] all)
        {
            var row = RaceUi.Box(parent); row.style.flexDirection = FlexDirection.Row;
            int left = all.Length;
            foreach (var (text, on, pick) in all)
            {
                var chip = RaceUi.Box(row, -1f, 44f).Edge(Palette.Ink, 12f, 2f); chip.name = "wahl-" + text.ToLowerInvariant().Replace(' ', '-');
                chip.style.flexGrow = text.Length > 8 ? 1.4f : 1f; chip.style.flexShrink = 1f; chip.style.flexBasis = 0f; chip.style.justifyContent = Justify.Center; chip.style.marginRight = --left == 0 ? 0f : 4f;
                var label = RaceUi.Label(chip, text, all.Length > 2 ? 13f : 14f, Palette.Ink);
                hud.Tap(chip, () => { if (busy || on()) return; Sfx.Play("click"); pick(); Build(); });
                chips.Add((chip, label, on));
            }
            return row;
        }

        VisualElement Round(VisualElement parent, string sign, float size, System.Action action)
        {
            var b = RaceUi.Box(parent); b.AddToClassList("gsg-round"); b.style.marginRight = 0f; b.style.flexShrink = 0f;
            if (sign != "") RaceUi.Label(b, sign, size, Palette.Paper, true);
            hud.Tap(b, () => { if (busy) return; Sfx.Play("click"); action(); });
            return b;
        }

        void Leaf(int by) { if (choice.Cup) choice.SetCup(true, choice.Races == RaceCup.Sizes[0] ? RaceCup.Sizes[1] : RaceCup.Sizes[0], RaceMemory.Luck()); else choice.Leaf(by); Build(); }
        void Roll() { if (choice.Cup) choice.Redraw(RaceMemory.Luck()); else choice.Roll(RaceMemory.Luck()); Build(); }

        /// <summary>Building a random track can take a moment: say so first, then do it.</summary>
        void Build()
        {
            if (choice.Cup || choice.Ready) { Fill(); return; }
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
            foreach (var (chip, text, on) in chips) { bool now = on(); chip.style.backgroundColor = now ? Palette.Gold : Palette.WithAlpha(Palette.Ink, 0.08f); text.style.color = Palette.Ink; }
            tools.Show(choice.Cup || choice.Random); number.Show(!choice.Cup); list.Show(choice.Cup); map.MarkDirtyRepaint();
            if (choice.Cup) { Cup(); return; }
            name.Set(choice.Name);
            if (busy || !choice.Ready) { line.Set($"Zufallsstrecke Nr. {choice.Number}"); parts.Set("Wird gebaut …"); return; }
            var t = choice.Current; string length = $"{t.Length / 1000f:0.0} km".Replace('.', ',') + (t.closed ? $" · {t.laps} Runden" : "");
            line.Set(choice.Random ? $"Zufall Nr. {choice.Number} · {RaceChoice.SizeNames[(int)t.size + 1]} · {length}" : $"{RaceChoice.SizeNames[(int)t.size + 1]} · {length}");
            parts.Set(string.Join(" · ", TrackKit.Names(t, choice.Random ? 7 : 9)));
        }

        /// <summary>The Grand Prix: its tracks in order.</summary>
        void Cup()
        {
            var plan = choice.Plan; list.Clear();
            for (int i = 0; i < plan.stops.Count; i++)
            {
                var entry = RaceUi.Box(list); entry.style.flexDirection = FlexDirection.Row; 
                RaceUi.Label(entry, $"{i + 1}. {plan.Name(i)}", 12.5f, Palette.Paper);
                RaceUi.Label(entry, RaceChoice.SizeNames[(int)plan.Size(i) + 1], 12.5f, Palette.Accent).style.marginLeft = 8f;
            }
            name.Set($"Grand Prix, {plan.stops.Count} Rennen"); line.Set("Punkte nach jedem Rennen"); parts.Set(choice.kart ? "Platz 1 bis 6 bringt 10, 7, 5, 3, 2 und 1 Punkt." : "Ein Versuch je Strecke. Jede Medaille bringt 1 bis 4 Punkte.");
        }

        // ---- typing in a number ------------------------------------------------------------------

        void Keypad()
        {
            string typed = ""; VisualElement pad = null; Label shown = null;
            void Show() => shown.Set(typed == "" ? "Nummer" : typed);
            pad = hud.Panel(null, "Nummer eingeben", "0–2999 kurz, 3000–6999 mittel, 7000–9999 lang. Gleiche Nummer, gleiche Strecke.", new List<(string, Hud.Tone, System.Action)>
            {
                ("Abbrechen", Hud.Tone.Stone, () => hud.Close(pad)),
                ("Fertig", Hud.Tone.Gold, () => { hud.Close(pad); if (typed != "") { choice.Dial(int.Parse(typed)); Build(); } })
            });
            var rows = pad.Q("rows"); rows.style.alignItems = Align.Center; rows.style.justifyContent = Justify.Center; rows.style.marginTop = 12f;
            shown = RaceUi.Label(rows, "", 30f, Palette.Wall, true); shown.style.width = 130f;
            var keys = RaceUi.Box(rows, 356f); keys.style.flexDirection = FlexDirection.Row; keys.style.flexWrap = Wrap.Wrap;
            foreach (var key in new[] { "1", "2", "3", "4", "5", "‹", "6", "7", "8", "9", "0" })
            {
                var b = Round(keys, key, 22f, () => { if (key == "‹") typed = typed == "" ? "" : typed[..^1]; else if (typed.Length < 4) typed = (typed + key).TrimStart('0'); Show(); });
                b.style.width = 50f; b.style.marginRight = 8f; b.style.marginBottom = 6f;
            }
            Show();
        }
    }
}

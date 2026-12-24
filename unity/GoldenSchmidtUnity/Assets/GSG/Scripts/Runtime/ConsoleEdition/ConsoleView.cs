using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using GSG.Kombat;
using GSG.Racing;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.ConsoleEdition
{
    // One fixed reference size on TV. Rebuild only on navigation, choice or countdown changes.
    sealed class ConsoleView : IDisposable
    {
        readonly VisualElement layer = new();
        readonly Font title = Resources.Load<Font>("GSG/Fonts/LilitaOne-Regular");
        readonly Texture2D valley = Art("valley"), island = Art("island");
        readonly Texture2D[] posters = { Art("golden-kombat"), Art("kart-adventure"), Art("tricky-tracks") };
        static readonly Color Glass = Palette.Hex("#1f1c54ee"), Stone = Palette.Hex("#605575");
        static readonly Color Gold = Palette.Gold, Ink = Palette.Ink, Paper = Palette.Paper;
        ConsoleFlow flow;
        /// <summary>Who steers the page: P1, in a pause its owner.</summary>
        int Lead => flow.Screen is Page.Pause or Page.Help or Page.Confirm ? flow.Owner : 0;
        string Back => KeyMap.BackLabel(flow, Lead);
        string Nav => $"{KeyMap.Label(flow, Lead, Key.Cross)} bestätigen     ·     {Back} zurück";
        readonly Texture2D[] portraits = ConsoleFlow.Figures.Select(f => Art("portraits/" + f.id)).ToArray();
        (Page, int, int, int, int, bool, int, string, string, int, int, int, int, bool, object, object, int, bool) last;
        int waiting;
        VisualElement stage;

        public ConsoleView(VisualElement parent)
        {
            layer.StretchToParentSize();
            layer.style.alignItems = Align.Center;
            layer.style.justifyContent = Justify.Center;
            parent.Add(layer);
        }

        static Texture2D Art(string name)
        {
            string file = Path.Combine(Application.streamingAssetsPath, "Console", name + ".png");
            if (!File.Exists(file)) return null;
            var texture = new Texture2D(2, 2);
            texture.LoadImage(File.ReadAllBytes(file), true);
            return texture;
        }

        public void Dispose()
        {
            foreach (var t in portraits.Concat(posters).Append(valley).Append(island)) if (t) UnityEngine.Object.Destroy(t);
        }

        static VisualElement Box(VisualElement parent, float width, float height, Color bg, int radius = 16)
        {
            var box = new VisualElement();
            box.style.width = width; box.style.height = height;
            box.style.backgroundColor = bg;
            box.style.alignItems = Align.Center; box.style.justifyContent = Justify.Center;
            box.style.borderTopLeftRadius = box.style.borderTopRightRadius =
                box.style.borderBottomLeftRadius = box.style.borderBottomRightRadius = radius;
            box.style.flexShrink = 0;
            parent.Add(box);
            return box;
        }

        static void Outline(VisualElement box, Color color, float size)
        {
            box.style.borderTopWidth = box.style.borderBottomWidth =
                box.style.borderLeftWidth = box.style.borderRightWidth = size;
            box.style.borderTopColor = box.style.borderBottomColor =
                box.style.borderLeftColor = box.style.borderRightColor = color;
        }

        Label Text(VisualElement parent, string text, int size, Color color, bool display = false)
        {
            var el = new Label(text);
            el.style.fontSize = size; el.style.color = color;
            el.style.unityTextAlign = TextAnchor.MiddleCenter;
            el.style.paddingTop = el.style.paddingBottom = el.style.marginTop = el.style.marginBottom = 0;
            el.style.flexShrink = 0;
            if (display) el.style.unityFont = title;
            parent.Add(el);
            return el;
        }

        VisualElement Row(VisualElement parent, int width, int height)
        {
            var row = Box(parent, width, height, Color.clear);
            row.style.flexDirection = FlexDirection.Row;
            row.style.justifyContent = Justify.SpaceBetween;
            return row;
        }

        void Button(VisualElement parent, string name, int index, int width = 300)
        {
            bool focus = flow.Focus == index;
            var box = Box(parent, width, 49, focus ? Gold : Stone, 14);
            box.style.marginTop = 10;
            Outline(box, focus ? Paper : Palette.Hex("#9584ae"), focus ? 3 : 1);
            box.style.borderBottomWidth = 5;
            box.style.borderBottomColor = focus ? Palette.Hex("#f1aa4c") : Ink;
            Text(box, focus ? "›  " + name + "  ‹" : name, 22, focus ? Ink : Paper, true);
        }

        void Foot(string text)
        {
            var bar = Box(stage, 846, 38, Glass, 19);
            bar.style.position = Position.Absolute; bar.style.bottom = 28;
            Text(bar, text, 16, Paper);
        }

        VisualElement Panel(string heading, int width, int height)
        {
            var card = Box(stage, width, height, Glass, 24);
            Outline(card, Palette.WithAlpha(Gold, .55f), 2);
            card.style.marginBottom = 44;
            Text(card, heading, 36, Gold, true).style.marginBottom = 10;
            return card;
        }

        public void Render(ConsoleFlow f, RenderTexture[] pictures)
        {
            var sim = f.Match;
            bool select = f.Screen == Page.Duel && sim != null && sim.phase == "select";
            int time = select ? (int)Math.Ceiling((KombatSim.SelectMs - sim.time + sim.phaseAt) / 1000) : -1;
            var state = (f.Screen, f.Focus, f.Missing, f.Owner,
                f.FigureIndex(0) + 16 * f.FigureIndex(1) + (f.Chosen(0) ? 256 : 0) + (f.Chosen(1) ? 512 : 0), f.Two, f.HelpSide,
                select ? sim.players[0].faction : null, select ? sim.players[1].faction : null,
                select ? time * 4 + (f.Choice(0) == "garde" ? 0 : 1) + (f.Choice(1) == "garde" ? 0 : 2) : -1,
                f.Device(0), f.Device(1), f.Game, f.Running, (object)f.Outcome.rows, (object)(f.Racing ? (f.Tracks.Number, f.Tracks.Size, f.Tracks.Plan) : (0, 0, null)), f.Digit, f.Racing && f.Tracks.Built);
            // The random track is built one frame after its card says so.
            if (f.Screen != Page.Track || f.Digit >= 0 || f.Tracks.Cup || f.Tracks.Ready) waiting = 0;
            else if (last == state && ++waiting > 2) { waiting = 0; _ = f.Tracks.Current; return; }
            if (last == state && stage != null) return;
            last = state; flow = f;
            layer.Clear();
            bool visible = f.Screen != Page.Duel || select;
            layer.style.display = visible ? DisplayStyle.Flex : DisplayStyle.None;
            if (!visible) return;
            layer.style.backgroundImage = new StyleBackground(f.Running ? null : valley);
            layer.style.backgroundSize = new BackgroundSize(BackgroundSizeType.Cover);
            layer.style.backgroundColor = !f.Running ? Ink : Palette.WithAlpha(Ink, .6f);
            stage = Box(layer, 960, 540, Color.clear, 0);
            VisualElement card;
            switch (f.Screen)
            {
                case Page.Home:
                    var home = Row(stage, 860, 414);
                    var board = Box(home, 384, 310, Glass, 30);
                    Outline(board, Gold, 2);
                    Text(board, "GSG", 75, Gold, true);
                    Text(board, "Console Edition", 40, Paper, true).style.marginBottom = 12;
                    Button(board, "Spielen", 0); Button(board, "Beenden", 1);
                    var cover = Box(home, 446, 446, Color.clear, 30);
                    cover.style.backgroundImage = island;
                    Outline(cover, Palette.WithAlpha(Gold, .8f), 2);
                    Foot(f.Device(0) < 0 ? KeyMap.Join(f) + " drücken" : Nav);
                    break;
                case Page.Games:
                    card = Panel("Spielauswahl", 878, 418);
                    var covers = Row(card, 822, 236);
                    for (int i = 0; i < ConsoleFlow.Playable; i++) Cover(covers, i);
                    var later = Row(card, 822, 62);
                    later.style.marginTop = 12; later.style.justifyContent = Justify.Center;
                    Text(later, "In Arbeit: " + string.Join(", ", ConsoleFlow.Games.Skip(ConsoleFlow.Playable).Select(g => g.title)), 17, Paper);
                    Foot(f.Device(0) < 0 ? $"P1 · {KeyMap.Join(f)} drücken" : Nav); break;
                case Page.Track: Tracks(); break;
                case Page.Mode: case Page.Join:
                    card = Panel(ConsoleFlow.Games[f.Game].title, 796, 395);
                    if (f.Screen == Page.Mode)
                    {
                        Button(card, f.Racing ? "Allein gegen fünf Bots" : "Gegen Bot", 0, 340); Button(card, f.Racing ? "Zu zweit, geteilter Bildschirm" : "Zu zweit", 1, 340);
                    }
                    else Text(card, $"Spieler 2 · {KeyMap.Join(f)} drücken", 21, Paper);
                    Seats(card, false);
                    Foot(f.Screen == Page.Mode ? Nav : $"{Back} zurück zur Moduswahl"); break;
                case Page.Figures: Figures(pictures); break;
                case Page.Duel:
                    card = Panel($"Fraktion wählen   ·   {time} s", 848, 312);
                    Seats(card, true);
                    Text(card, "Nach Ablauf der Zeit entscheidet der Zufall.", 15, Paper);
                    Foot($"Links / rechts wählen     ·     {Each(i => KeyMap.Label(f, i, Key.Cross))} bereit     ·     {KeyMap.Label(f, 0, Key.Options)} pausieren"); break;
                case Page.Pause:
                    card = Panel($"Pause   ·   {f.Label(f.Owner)}", 510, f.Racing ? 418 : 365);
                    Button(card, "Weiter", 0); Button(card, f.Racing ? "Steuerung" : "Steuerung & Kombos", 1);
                    Button(card, f.Cup ? "Grand Prix beenden" : "Neu starten", 2); if (f.Racing && !f.Cup) Button(card, "Andere Strecke", 3); Button(card, "Zur Spielauswahl", f.Racing && !f.Cup ? 4 : 3);
                    Foot(Nav); break;
                case Page.Help: if (f.Racing) Keys(); else Help(); break;
                case Page.Confirm:
                    card = Panel(f.Question, 590, 256);
                    Button(card, "Abbrechen", 0); Button(card, "Ja", 1);
                    Foot(Nav); break;
                case Page.Result when f.Racing: Standings(); break;
                case Page.Result:
                    int winner = sim.players.FindIndex(p => p.id == sim.winner);
                    card = Panel(winner < 0 ? "Unentschieden" : $"{f.Label(winner)} gewinnt · {f.Name(winner)}", 800, 400);
                    Text(card, $"{f.Name(0)}     {sim.players[0].rounds}  :  {sim.players[1].rounds}     {f.Name(1)}", 23, Paper);
                    Button(card, "Revanche", 0); Button(card, "Fraktionen ändern", 1);
                    Button(card, "Figuren ändern", 2); Button(card, "Zur Spielauswahl", 3);
                    Foot(Nav); break;
                case Page.Missing:
                    card = Panel(f.Device(0) < 0 && f.Device(1) < 0 && f.Two ? "Beide Controller getrennt" : $"{f.Label(f.Missing)} fehlt", 730, 200);
                    Text(card, $"{f.Label(f.Missing)} · {KeyMap.Join(f)} drücken", 21, Paper);
                    if (f.Device(0) >= 0 || f.Device(1) >= 0) Foot($"{KeyMap.BackLabel(f, 1 - f.Missing)} zur Spielauswahl");
                    break;
                case Page.Error:
                    card = Panel("Spiel konnte nicht starten", 798, 280);
                    var error = Text(card, f.Error, 17, Paper);
                    error.style.width = 740; error.style.whiteSpace = WhiteSpace.Normal;
                    Foot($"{Back} zur Spielauswahl"); break;
                case Page.Loading: Panel("Einen Moment …", 460, 140); break;
            }
        }

        // The fighters stand left and right as in the duel, the choice lies between them.
        void Figures(RenderTexture[] pictures)
        {
            var row = Row(stage, 880, 420);
            row.style.marginBottom = 34;
            if (flow.Solo) row.style.justifyContent = Justify.Center;
            Fighter(row, 0, pictures);
            var board = Box(row, 324, 420, Glass, 24);
            Outline(board, Palette.WithAlpha(Gold, .55f), 2);
            if (flow.Solo) board.style.marginLeft = 22;
            Text(board, flow.Solo ? "Figur wählen" : "Figuren wählen", 31, Gold, true).style.marginBottom = 14;
            for (int first = 0; first < ConsoleFlow.Figures.Length; first += ConsoleFlow.Columns)
            {
                var line = Row(board, 300, 128);
                line.style.justifyContent = Justify.Center;
                for (int n = first; n < Math.Min(first + ConsoleFlow.Columns, ConsoleFlow.Figures.Length); n++) Portrait(line, n);
            }
            if (!flow.Solo) Fighter(row, 1, pictures);
            string steer = Each(i => KeyMap.Steering(flow, i)), choose = Each(i => KeyMap.Label(flow, i, Key.Cross));
            Foot($"{steer} wählen     ·     {choose} bestätigen     ·     {Back} zurück");
        }

        /// <summary>One name while both players press the same, else one for each.</summary>
        string Each(Func<int, string> name) => !flow.Two || name(0) == name(1) ? name(0) : $"P1 {name(0)}, P2 {name(1)}";

        void Portrait(VisualElement line, int figure)
        {
            var seats = Enumerable.Range(0, flow.Solo ? 1 : 2).Where(i => flow.FigureIndex(i) == figure).ToArray();
            var card = Box(line, 92, 112, Ink, 12);
            card.style.marginLeft = card.style.marginRight = 4;
            card.style.overflow = Overflow.Hidden;
            Outline(card, seats.Length == 0 ? Stone : Palette.Player(seats[0]), seats.Length == 0 ? 2 : 4);
            // Both still on the same figure: each player's colour frames half of it.
            if (seats.Length == 2) card.style.borderRightColor = card.style.borderBottomColor = Palette.Player(1);
            if (portraits[figure])
            {
                card.style.backgroundImage = portraits[figure];
                // The app's portraits show the whole figure, only the Sonnenschmied's is a bust. On TV the face has to be readable.
                bool bust = ConsoleFlow.Figures[figure].id == ConsoleFlow.Sun;
                card.style.backgroundSize = bust ? new BackgroundSize(BackgroundSizeType.Cover)
                    : new BackgroundSize(Length.Percent(260), Length.Auto());
                card.style.backgroundPositionY = new BackgroundPosition(BackgroundPositionKeyword.Top, Length.Percent(bust ? 0 : 7));
            }
            else
            {
                var name = Text(card, ConsoleFlow.Figures[figure].name, 12, Paper);
                name.style.width = 82; name.style.whiteSpace = WhiteSpace.Normal;
            }
            if (seats.Length == 0) return;
            var tag = Box(card, seats.Length * 38, 21, Ink, 8);
            tag.style.position = Position.Absolute; tag.style.bottom = 4;
            Text(tag, string.Join("  ", seats.Select(flow.Label)), 14, Paper, true);
        }

        void Fighter(VisualElement row, int seat, RenderTexture[] pictures)
        {
            bool now = !flow.Chosen(seat) && (flow.Two || flow.Choosing(0) == seat);
            var side = Box(row, 268, 420, Glass, 24);
            side.style.justifyContent = Justify.FlexStart;
            Outline(side, Palette.Player(seat), now ? 4 : 2);
            var view = Box(side, 260, 320, Color.clear, 20);
            if (pictures != null) view.style.backgroundImage = Background.FromRenderTexture(pictures[seat]);
            Text(side, flow.Label(seat), 17, Palette.Player(seat), true).style.marginTop = 2;
            Text(side, flow.Name(seat), 22, Paper, true);
            Text(side, flow.Chosen(seat) ? "Bereit" : !now ? "Als Nächstes" : flow.Human(seat) ? "Wählt …" : "Gegner wählen", 16,
                flow.Chosen(seat) ? Palette.TileSafe : Paper).style.marginTop = 4;
        }

        /// <summary>A playable game as a cover: picture, name on a plate, one line about it. The chosen one lies in gold.</summary>
        void Cover(VisualElement parent, int index)
        {
            var (name, hint, _) = ConsoleFlow.Games[index];
            bool focus = flow.Focus == index;
            var card = Box(parent, 264, focus ? 236 : 218, focus ? Gold : Stone, 20);
            card.style.justifyContent = Justify.FlexStart; card.style.alignSelf = Align.Center;
            Outline(card, focus ? Paper : Palette.WithAlpha(Paper, .3f), focus ? 4 : 2);
            var art = Box(card, focus ? 256 : 260, focus ? 154 : 138, Ink, 15);
            art.style.backgroundImage = posters[index]; art.style.backgroundSize = new BackgroundSize(BackgroundSizeType.Cover);
            Text(card, name, 27, focus ? Ink : Paper, true).style.marginTop = 7;
            Text(card, hint, 14, focus ? Ink : Paper).style.marginTop = 2;
        }

        /// <summary>The tracks of a racing game side by side; the last card is the random track with its number.</summary>
        void Tracks()
        {
            var choice = flow.Tracks; bool dial = flow.Digit >= 0;
            var card = Panel(ConsoleFlow.Games[flow.Game].title + "   ·   Strecke wählen", 878, 418);
            Wishes(card, choice);
            if (choice.Cup) { Cup(card, choice.Plan); return; }
            var row = Row(card, 834, 236); int shown = 0;
            for (int i = 0; i < choice.Count; i++) if (choice.Shows(i)) shown++;
            row.style.justifyContent = shown > 3 ? Justify.SpaceBetween : Justify.SpaceEvenly;
            for (int i = 0; i < choice.Count; i++) if (choice.Shows(i)) Track(row, i, shown > 4 ? 160 : 202);
            bool random = choice.Random, ready = !random || choice.Built;
            var parts = Box(card, 820, 66, Color.clear); parts.style.marginTop = 6;
            if (dial)
            {
                Text(parts, "Gleiche Nummer, gleiche Strecke. So fahrt ihr auf dem Handy und hier dasselbe Rennen.", 17, Paper);
                Text(parts, "Links / rechts Stelle wählen   ·   hoch / runter Ziffer ändern", 16, Gold).style.marginTop = 4;
            }
            else
            {
                var list = Text(parts, ready ? string.Join("   ·   ", TrackKit.Names(choice.Current)) : "Wird gebaut …", 17, Paper);
                list.style.width = 800; list.style.whiteSpace = WhiteSpace.Normal;
            }
            string Name(Key key) => KeyMap.Label(flow, 0, key);
            Foot(dial ? $"{Name(Key.Cross)} fertig" : $"{Name(Key.Cross)} wählen     ·     {Name(Key.Square)} Zufallsstrecke würfeln     ·     {Name(Key.Triangle)} Nummer     ·     {Back} zurück");
        }

        /// <summary>Single race or Grand Prix, and which length.</summary>
        void Wishes(VisualElement card, RaceChoice choice)
        {
            var row = Row(card, 834, 32); row.style.marginBottom = 4;
            void Group(string key, (string text, bool on)[] all)
            {
                var group = Box(row, all.Length * 88 + 62, 32, Color.clear); group.style.flexDirection = FlexDirection.Row;
                Text(group, key, 15, Gold).style.marginRight = 8;
                foreach (var (text, on) in all) { var chip = Box(group, 84, 28, on ? Gold : Palette.WithAlpha(Ink, .6f), 10); chip.style.marginRight = 4; Text(chip, text, 14, on ? Ink : Paper); }
            }
            Group(KeyMap.Label(flow, 0, Key.R1), new[] { ("Einzeln", !choice.Cup), ("Grand Prix", choice.Cup) });
            Group("↑ ↓", RaceChoice.SizeNames.Select((n, i) => (n, choice.Size == i - 1)).ToArray());
        }

        /// <summary>The drawn Grand Prix: its tracks from left to right.</summary>
        void Cup(VisualElement card, RaceCup plan)
        {
            var row = Row(card, 834, 200); row.style.justifyContent = Justify.SpaceEvenly;
            for (int i = 0; i < plan.stops.Count; i++)
            {
                var stop = Box(row, plan.stops.Count > 3 ? 158 : 240, 150, Stone, 20); Outline(stop, Palette.WithAlpha(Paper, .3f), 2);
                Text(stop, (i + 1).ToString(), 44, Gold, true);
                var name = Text(stop, plan.Name(i), plan.stops.Count > 3 ? 15 : 20, Paper, true); name.style.whiteSpace = WhiteSpace.Normal; name.style.unityTextAlign = TextAnchor.MiddleCenter;
                Text(stop, RaceChoice.SizeNames[(int)plan.Size(i) + 1] + (plan.Random(i) ? $"   ·   Nr. {plan.stops[i].number}" : ""), 14, Paper).style.marginTop = 4;
            }
            Text(card, plan.kart ? "Punkte je Rennen: 10, 7, 5, 3, 2 und 1. Wer am Ende die meisten hat, gewinnt den Pokal." : "Ein Versuch je Strecke. Jede Medaille bringt 1 bis 4 Punkte.", 17, Paper).style.marginTop = 10;
            Foot($"{KeyMap.Label(flow, 0, Key.Cross)} starten     ·     links / rechts 3 oder 5 Rennen     ·     {KeyMap.Label(flow, 0, Key.Square)} neu auslosen     ·     {Back} zurück");
        }

        void Track(VisualElement parent, int index, int wide)
        {
            var choice = flow.Tracks; bool focus = flow.Focus == index, random = index == choice.Fixed, there = !random || choice.Built;
            var card = Box(parent, wide, focus ? 236 : 218, focus ? Gold : Stone, 20); var ink = focus ? Ink : Paper;
            card.style.justifyContent = Justify.FlexStart; card.style.alignSelf = Align.Center;
            Outline(card, focus ? Paper : Palette.WithAlpha(Paper, .3f), focus ? 4 : 2);
            var map = Box(card, focus ? wide - 8 : wide - 4, focus ? 142 : 128, Palette.Hex("#4b3f86"), 15);
            if (there) { var track = choice.Track(index); map.generateVisualContent += ctx => TrackMap.Draw(ctx.painter2D, track, map.contentRect, 14f, 5f); }
            else Text(map, "?", 80, Gold, true);
            Text(card, random && !there ? "Zufallsstrecke" : choice.NameOf(index), wide < 200 ? 16 : 19, ink, true).style.marginTop = 8;
            if (!random || flow.Digit < 0)
            {
                if (random) Text(card, $"Zufall Nr. {choice.Number}", 14, ink).style.marginTop = 2;
                if (there) Text(card, Distance(choice.Track(index)), wide < 200 ? 12 : 14, ink).style.marginTop = 2;
                return;
            }
            var digits = Row(card, 122, 30); string number = choice.Number.ToString("0000");
            for (int i = 0; i < ConsoleFlow.Digits; i++) { var cell = Box(digits, 27, 30, i == flow.Digit ? Ink : Palette.WithAlpha(Ink, .14f), 7); Text(cell, number[i].ToString(), 21, i == flow.Digit ? Gold : Ink, true); }
        }

        static string Distance(RaceTrack t) => $"{RaceChoice.SizeNames[(int)t.size + 1]} · {t.Length / 1000f:0.0} km".Replace('.', ',') + (t.closed ? $" · {t.laps} Runden" : "");

        void Keys()
        {
            var card = Panel(flow.Two ? "Steuerung   ·   " + flow.Label(flow.HelpSide) : "Steuerung", 640, 392);
            foreach (var (label, action) in KeyMap.Race(flow, flow.HelpSide))
            {
                var row = Row(card, 540, 38);
                Text(row, label, 19, Gold); Text(row, action, 18, Paper);
            }
            Foot((flow.Two ? "Links / rechts Platz wechseln     ·     " : "") + $"{Back} zurück");
        }

        void Standings()
        {
            var o = flow.Outcome;
            var card = Panel(o.title, 800, 416);
            var body = Text(card, o.text, 17, Paper); body.style.width = 720; body.style.whiteSpace = WhiteSpace.Normal; body.style.marginBottom = 8;
            foreach (var (rgb, name, value) in o.rows)
            {
                var row = Row(card, 520, 29);
                var left = Box(row, 330, 29, Color.clear); left.style.flexDirection = FlexDirection.Row; left.style.justifyContent = Justify.FlexStart;
                var dot = Box(left, 16, 16, new Color32((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb, 255), 8); dot.style.marginRight = 12; Outline(dot, Ink, 2);
                Text(left, name, 18, Paper); Text(row, value, 19, Gold, true);
            }
            var buttons = Row(card, 756, 62); buttons.style.marginTop = 6;
            Button(buttons, o.again, 0, 244); Button(buttons, flow.Cup ? "Grand Prix beenden" : "Andere Strecke", 1, 244); Button(buttons, "Zur Spielauswahl", 2, 244);
            Foot(Nav);
        }

        void Seats(VisualElement parent, bool pick)
        {
            var row = Row(parent, 740, pick ? 174 : 110);
            for (int i = 0; i < 2; i++)
            {
                var side = Box(row, 360, pick ? 150 : 90, Palette.WithAlpha(Ink, .8f));
                Outline(side, Palette.Player(i), 2);
                Text(side, pick ? flow.Label(i) + "   ·   " + flow.Name(i) : flow.Label(i), 23, Paper, true);
                if (pick)
                {
                    bool ready = flow.Match.players[i].faction != "";
                    string faction = flow.Choice(i);
                    var color = faction == "garde" ? Gold : Palette.Hold;
                    string name = KombatSim.FactionNames[faction];
                    Text(side, ready ? name : $"‹  {name}  ›", 27, color, true);
                    Text(side, faction == "garde" ? "Harte Treffer und Konter" : "Tempo und lange Kombos", 15, Paper);
                    Text(side, ready ? "Bereit" : "Wählt …", 17, ready ? Palette.TileSafe : Paper);
                }
                else Text(side, flow.Human(i) ? KeyMap.Name(flow, i) : "Computer", 16, Gold);
            }
        }

        VisualElement Line(VisualElement parent, int width, string name, string input)
        {
            var line = Row(parent, width, 18);
            Text(line, name, 14, Paper);
            Text(line, input, 14, Gold);
            return line;
        }

        void Help()
        {
            int side = flow.HelpSide;
            string faction = flow.Choice(side);
            var card = Panel(flow.Label(side) + "   ·   " + KombatSim.FactionNames[faction], 852, 424);
            var cols = Row(card, 796, 344);
            var left = Box(cols, 316, 344, Color.clear);
            var right = Box(cols, 440, 344, Color.clear);
            left.style.justifyContent = right.style.justifyContent = Justify.FlexStart;
            string Name(Key key) => KeyMap.Label(flow, side, key);
            Line(left, 316, KeyMap.Steering(flow, side), "Bewegen und Richtung");
            foreach (var key in PadMap.Buttons) Line(left, 316, KeyMap.Label(flow, side, key.key, true), key.action);
            foreach (var step in KombatSim.Steps) Line(left, 316, step.input.Replace(" ", " · "), step.name);
            // On a keyboard A is also a direction: the lists name the key itself.
            bool keys = Name(Key.Square) != PadMap.Label(Key.Square);
            string attack = keys ? Name(Key.Square) : "A";
            Text(left, "Vor = zum Gegner" + (keys ? "" : $"     ·     A = {Name(Key.Square)}"), 14, Gold).style.marginTop = 8;
            Text(left, "Fatality bei „FINISH IT!“", 21, Gold, true).style.marginTop = 16;
            string[] dirs = { "", "vor", "zurück", "runter", "hoch" };
            foreach (var fat in KombatSim.Fatalities[faction])
            {
                Line(left, 316, fat.name, fat.range).style.marginTop = 6;
                Line(left, 316, "", string.Join(" · ", fat.seq.Select(d => dirs[d])) + " + " + Name(fat.button == "a" ? Key.Square : Key.Triangle));
            }
            Text(right, "Kombos, Spezial und Ulti", 21, Gold, true).style.marginBottom = 4;
            foreach (var move in KombatSim.DirectionalStrings[faction].Concat(KombatSim.Specials[faction]).Concat(KombatSim.Ultis[faction]))
                Line(right, 440, move.name, Regex.Replace(move.input, @"\bA\b", attack).Replace("Spezial", Name(Key.Triangle)).Replace("Ulti", Name(Key.R2)));
            for (int i = 0; i < KombatSim.MeterUses.Length; i++)
            {
                var use = KombatSim.MeterUses[i];
                var line = Line(right, 440, use.name, use.input.Replace("Block", Name(Key.R1)).Replace("Spezial", Name(Key.Triangle)).Replace("Ulti", Name(Key.R2)));
                if (i == 0) line.style.marginTop = 8;
            }
            Foot($"Links / rechts Platz wechseln     ·     {Back} zurück");
        }
    }
}

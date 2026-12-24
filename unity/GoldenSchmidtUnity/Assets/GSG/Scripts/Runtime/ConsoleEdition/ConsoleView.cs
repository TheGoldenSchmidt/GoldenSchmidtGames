using System;
using System.IO;
using System.Linq;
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
        static readonly string Cross = PadMap.Label(Key.Cross), Circle = PadMap.Label(Key.Circle);
        static readonly string Nav = $"{Cross} bestätigen     ·     {Circle} zurück";
        ConsoleFlow flow;
        (Page, int, int, int, bool, bool, int, string, string, int, int, bool, object, int, int, bool) last;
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
            foreach (var t in posters.Append(valley).Append(island)) if (t) UnityEngine.Object.Destroy(t);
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

        public void Render(ConsoleFlow f)
        {
            var sim = f.Match;
            bool select = f.Screen == Page.Duel && sim != null && sim.phase == "select";
            int time = select ? (int)Math.Ceiling((KombatSim.SelectMs - sim.time + sim.phaseAt) / 1000) : -1;
            var state = (f.Screen, f.Focus, f.Missing, f.Owner, f.Swap, f.Two, f.HelpSide,
                select ? sim.players[0].faction : null, select ? sim.players[1].faction : null,
                select ? time * 4 + (f.Choice(0) == "garde" ? 0 : 1) + (f.Choice(1) == "garde" ? 0 : 2) : -1,
                f.Game, f.Running, (object)f.Outcome.rows, f.Racing ? f.Tracks.Number : 0, f.Digit, f.Racing && f.Tracks.Built);
            // The random track is built one frame after its card says so.
            if (f.Screen != Page.Track || f.Digit >= 0 || f.Tracks.Ready) waiting = 0;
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
                    Foot(f.Device(0) < 0 ? $"Controller verbinden und {Cross} drücken" : Nav);
                    break;
                case Page.Games:
                    card = Panel("Spielauswahl", 878, 418);
                    var covers = Row(card, 822, 236);
                    for (int i = 0; i < ConsoleFlow.Playable; i++) Cover(covers, i);
                    var later = Row(card, 822, 62);
                    later.style.marginTop = 12; later.style.justifyContent = Justify.Center;
                    Text(later, "In Arbeit: " + string.Join(", ", ConsoleFlow.Games.Skip(ConsoleFlow.Playable).Select(g => g.title)), 17, Paper);
                    Foot(f.Device(0) < 0 ? $"P1 · Controller verbinden und {Cross} drücken" : Nav); break;
                case Page.Track: Tracks(); break;
                case Page.Mode: case Page.Join:
                    card = Panel(ConsoleFlow.Games[f.Game].title, 796, 395);
                    if (f.Screen == Page.Mode)
                    {
                        Button(card, f.Racing ? "Allein gegen fünf Bots" : "Gegen Bot", 0, 340); Button(card, f.Racing ? "Zu zweit, geteilter Bildschirm" : "Zu zweit", 1, 340);
                        Text(card, "Links / rechts   ·   Figuren tauschen", 17, Gold).style.marginTop = 18;
                    }
                    else Text(card, $"Spieler 2 · {Cross} am zweiten Controller drücken", 21, Paper);
                    Seats(card, false);
                    Foot(f.Screen == Page.Mode ? Nav : $"{Circle} zurück zur Moduswahl"); break;
                case Page.Duel:
                    card = Panel($"Fraktion wählen   ·   {time} s", 848, 312);
                    Seats(card, true);
                    Text(card, "Nach Ablauf der Zeit entscheidet der Zufall.", 15, Paper);
                    Foot($"Links / rechts wählen     ·     {Cross} bereit     ·     Options pausieren"); break;
                case Page.Pause:
                    card = Panel($"Pause   ·   {f.Label(f.Owner)}", 510, f.Racing ? 418 : 365);
                    Button(card, "Weiter", 0); Button(card, f.Racing ? "Steuerung" : "Steuerung & Kombos", 1);
                    Button(card, "Neu starten", 2); if (f.Racing) Button(card, "Andere Strecke", 3); Button(card, "Zur Spielauswahl", f.Racing ? 4 : 3);
                    Foot(Nav); break;
                case Page.Help: if (f.Racing) Keys(); else Help(); break;
                case Page.Confirm:
                    card = Panel(f.Question, 590, 256);
                    Button(card, "Abbrechen", 0); Button(card, "Ja", 1);
                    Foot(Nav); break;
                case Page.Result when f.Racing: Standings(); break;
                case Page.Result:
                    int winner = sim.players.FindIndex(p => p.id == sim.winner);
                    card = Panel(winner < 0 ? "Unentschieden" : $"{f.Label(winner)} gewinnt · {f.Name(winner)}", 800, 346);
                    Text(card, $"{f.Name(0)}     {sim.players[0].rounds}  :  {sim.players[1].rounds}     {f.Name(1)}", 23, Paper);
                    Button(card, "Revanche", 0); Button(card, "Fraktionen ändern", 1); Button(card, "Zur Spielauswahl", 2);
                    Foot(Nav); break;
                case Page.Missing:
                    card = Panel(f.Device(0) < 0 && f.Device(1) < 0 && f.Two ? "Beide Controller getrennt" : $"{f.Label(f.Missing)} fehlt", 730, 200);
                    Text(card, $"{f.Label(f.Missing)} · Controller verbinden und {Cross} drücken", 21, Paper);
                    if (f.Device(0) >= 0 || f.Device(1) >= 0) Foot($"{Circle} zur Spielauswahl");
                    break;
                case Page.Error:
                    card = Panel("Spiel konnte nicht starten", 798, 280);
                    var error = Text(card, f.Error, 17, Paper);
                    error.style.width = 740; error.style.whiteSpace = WhiteSpace.Normal;
                    Foot($"{Circle} zur Spielauswahl"); break;
                case Page.Loading: Panel("Einen Moment …", 460, 140); break;
            }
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
            var row = Row(card, 834, 236);
            for (int i = 0; i < choice.Count; i++) Track(row, i);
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
            Foot(dial ? $"{Cross} fertig" : $"{Cross} wählen     ·     {PadMap.Label(Key.Square)} Zufallsstrecke würfeln     ·     {PadMap.Label(Key.Triangle)} Nummer     ·     {Circle} zurück");
        }

        void Track(VisualElement parent, int index)
        {
            var choice = flow.Tracks; bool focus = flow.Focus == index, random = index == choice.Fixed, there = !random || choice.Built;
            var card = Box(parent, 202, focus ? 236 : 218, focus ? Gold : Stone, 20); var ink = focus ? Ink : Paper;
            card.style.justifyContent = Justify.FlexStart; card.style.alignSelf = Align.Center;
            Outline(card, focus ? Paper : Palette.WithAlpha(Paper, .3f), focus ? 4 : 2);
            var map = Box(card, focus ? 194 : 198, focus ? 142 : 128, Palette.Hex("#4b3f86"), 15);
            if (there) { var track = choice.Track(index); map.generateVisualContent += ctx => TrackMap.Draw(ctx.painter2D, track, map.contentRect, 14f, 5f); }
            else Text(map, "?", 80, Gold, true);
            Text(card, random && !there ? "Zufallsstrecke" : choice.NameOf(index), 19, ink, true).style.marginTop = 8;
            if (!random || flow.Digit < 0)
            {
                if (random) Text(card, $"Zufall Nr. {choice.Number}", 14, ink).style.marginTop = 2;
                if (there) Text(card, Length(choice.Track(index)), 14, ink).style.marginTop = 2;
                return;
            }
            var digits = Row(card, 122, 30); string number = choice.Number.ToString("0000");
            for (int i = 0; i < ConsoleFlow.Digits; i++) { var cell = Box(digits, 27, 30, i == flow.Digit ? Ink : Palette.WithAlpha(Ink, .14f), 7); Text(cell, number[i].ToString(), 21, i == flow.Digit ? Gold : Ink, true); }
        }

        static string Length(RaceTrack t) => $"{t.Length / 1000f:0.0} km".Replace('.', ',') + (t.closed ? $" · {t.laps} Runden" : "");

        void Keys()
        {
            var card = Panel("Steuerung", 640, 392);
            foreach (var (label, action) in flow.Target == "kart" ? PadMap.Kart : PadMap.Tricky)
            {
                var row = Row(card, 540, 38);
                Text(row, label, 19, Gold); Text(row, action, 18, Paper);
            }
            Foot($"{Circle} zurück");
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
            Button(buttons, o.again, 0, 244); Button(buttons, "Andere Strecke", 1, 244); Button(buttons, "Zur Spielauswahl", 2, 244);
            Foot(Nav);
        }

        void Seats(VisualElement parent, bool pick)
        {
            var row = Row(parent, 740, pick ? 174 : 110);
            for (int i = 0; i < 2; i++)
            {
                var side = Box(row, 360, pick ? 150 : 90, Palette.WithAlpha(Ink, .8f));
                Outline(side, Palette.Player(i), 2);
                Text(side, flow.Label(i) + "   ·   " + flow.Name(i), 23, Paper, true);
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
                else Text(side, !flow.Human(i) ? "Computer" : flow.Device(i) >= 0 ? "Verbunden" : "Zweiter Controller benötigt", 16, Gold);
            }
        }

        void Help()
        {
            int side = flow.HelpSide;
            string faction = flow.Choice(side);
            var card = Panel(flow.Label(side) + "   ·   " + KombatSim.FactionNames[faction], 852, 424);
            var cols = Row(card, 802, 317);
            var left = Box(cols, 330, 317, Color.clear);
            var right = Box(cols, 452, 317, Color.clear);
            foreach (var key in PadMap.Buttons) Text(left, key.label + "   " + key.action, 15, Paper);
            foreach (var step in KombatSim.Steps) Text(left, "Stick " + step.input + "   " + step.name, 15, Paper);
            Text(left, "Vor = zum Gegner", 16, Gold).style.marginTop = 12;
            Text(left, "A = " + PadMap.Label(Key.Square), 16, Gold);
            Text(right, "Kombos und Spezial", 21, Gold, true);
            foreach (var move in KombatSim.DirectionalStrings[faction].Concat(KombatSim.Specials[faction]))
                Text(right, move.name + "   " + move.input.Replace("Spezial", PadMap.Label(Key.Triangle)).Replace("Super", PadMap.Label(Key.R2)), 14, Paper);
            string[] dirs = { "", "vor", "zurück", "runter", "hoch" };
            foreach (var fat in KombatSim.Fatalities[faction]) Text(card, fat.name + " (" + fat.range + ")   " + string.Join(" · ", fat.seq.Select(d => dirs[d])) +
                " + " + PadMap.Label(fat.button == "a" ? Key.Square : Key.Triangle), 16, Gold);
            Foot("Links / rechts Platz wechseln     ·     Kreis zurück");
        }
    }
}

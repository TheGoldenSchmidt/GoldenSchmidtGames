using System;
using System.IO;
using System.Linq;
using GSG.Kombat;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.ConsoleEdition
{
    // One fixed reference size on TV. Rebuild only on navigation, choice or countdown changes.
    sealed class ConsoleView : IDisposable
    {
        readonly VisualElement layer = new();
        readonly Font title = Resources.Load<Font>("GSG/Fonts/LilitaOne-Regular");
        readonly Texture2D valley = Art("valley"), island = Art("island"), poster = Art("golden-kombat");
        static readonly Color Glass = Palette.Hex("#1f1c54ee"), Stone = Palette.Hex("#605575");
        static readonly Color Gold = Palette.Gold, Ink = Palette.Ink, Paper = Palette.Paper;
        static readonly string Cross = PadMap.Label(Key.Cross), Circle = PadMap.Label(Key.Circle);
        static readonly string Nav = $"{Cross} bestätigen     ·     {Circle} zurück";
        ConsoleFlow flow;
        (Page, int, int, int, bool, bool, int, string, string, int) last;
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
            foreach (var t in new[] { valley, island, poster }) if (t) UnityEngine.Object.Destroy(t);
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
            bool select = f.Screen == Page.Duel && sim.phase == "select";
            int time = select ? (int)Math.Ceiling((KombatSim.SelectMs - sim.time + sim.phaseAt) / 1000) : -1;
            var state = (f.Screen, f.Focus, f.Missing, f.Owner, f.Swap, f.Two, f.HelpSide,
                select ? sim.players[0].faction : null, select ? sim.players[1].faction : null,
                select ? time * 4 + (f.Choice(0) == "garde" ? 0 : 1) + (f.Choice(1) == "garde" ? 0 : 2) : -1);
            if (last == state && stage != null) return;
            last = state; flow = f;
            layer.Clear();
            bool visible = f.Screen != Page.Duel || select;
            layer.style.display = visible ? DisplayStyle.Flex : DisplayStyle.None;
            if (!visible) return;
            layer.style.backgroundImage = new StyleBackground(sim == null ? valley : null);
            layer.style.backgroundSize = new BackgroundSize(BackgroundSizeType.Cover);
            layer.style.backgroundColor = sim == null ? Ink : Palette.WithAlpha(Ink, .6f);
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
                    card = Panel("Spielauswahl", 858, 406);
                    var feature = Row(card, 792, 151);
                    feature.style.backgroundColor = Gold;
                    feature.style.justifyContent = Justify.Center;
                    Outline(feature, Paper, 3);
                    Box(feature, 126, 126, Color.clear).style.backgroundImage = poster;
                    var info = Box(feature, 385, 126, Color.clear);
                    Text(info, ConsoleFlow.Games[0].title, 44, Ink, true);
                    Text(info, ConsoleFlow.Games[0].hint, 19, Ink);
                    Text(card, "Demnächst", 23, Paper, true).style.marginTop = 15;
                    var games = Row(card, 808, 84);
                    foreach (var g in ConsoleFlow.Games.Skip(1))
                    {
                        var preview = Box(games, 198, 76, Palette.WithAlpha(Stone, .65f), 11);
                        Text(preview, g.title, 18, Paper, true);
                        var hint = Text(preview, g.hint, 13, Paper);
                        hint.style.width = 184; hint.style.whiteSpace = WhiteSpace.Normal;
                    }
                    Foot(f.Device(0) < 0 ? $"P1 · Controller verbinden und {Cross} drücken" : Nav); break;
                case Page.Mode: case Page.Join:
                    card = Panel("Golden Kombat", 796, 395);
                    if (f.Screen == Page.Mode)
                    {
                        Button(card, "Gegen Bot", 0); Button(card, "Zu zweit", 1);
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
                    card = Panel($"Pause   ·   {f.Label(f.Owner)}", 510, 365);
                    Button(card, "Weiter", 0); Button(card, "Steuerung & Kombos", 1);
                    Button(card, "Neu starten", 2); Button(card, "Zur Spielauswahl", 3);
                    Foot(Nav); break;
                case Page.Help: Help(); break;
                case Page.Confirm:
                    card = Panel(f.Question, 590, 256);
                    Button(card, "Abbrechen", 0); Button(card, "Ja", 1);
                    Foot(Nav); break;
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
                    card = Panel("Duell konnte nicht starten", 798, 280);
                    var error = Text(card, f.Error, 17, Paper);
                    error.style.width = 740; error.style.whiteSpace = WhiteSpace.Normal;
                    Foot($"{Circle} zur Spielauswahl"); break;
                case Page.Loading: Panel("Einen Moment …", 460, 140); break;
            }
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

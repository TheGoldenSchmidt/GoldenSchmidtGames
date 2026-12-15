using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Kombat
{
    /// <summary>
    /// Golden Kombat's own HUD on top of the shared one (held sideways): health and super bars with
    /// round marks left and right of the round clock, the thumb arc (Schlag, Tritt, Block held,
    /// Spezial, Super, Wurf), the faction pick, the VS cards, the move list, the fatality hint and the
    /// announcer ("Runde 1", "FIGHT!", "K.O.", "FINISH IT!", "FATALITY"). Texts as in the web view.
    /// </summary>
    public partial class KombatGame
    {
        class Plate
        {
            public VisualElement root, fill, trail, meter, emblem, dots;
            public Label name;
            public float shownHp = 1f, trailHp = 1f;
            public string faction = "-";
            public int rounds = -1;
        }

        readonly Plate[] plates = new Plate[2];
        VisualElement top, pick, vs, moves, finishHint, superRing, movesButton;
        Label clock, roundLabel, announce, announceSub, note, pickStatus, finishRange;
        readonly VisualElement[] pickCards = new VisualElement[2];
        readonly Label[] pickTags = new Label[2];
        VisualElement finishArrows;
        Font titleFont;
        string announceKey = "", movesFaction = "", finishFaction = "";
        float noteUntil, superCharge;
        int lastFace;

        static readonly Color Plum = Palette.KombatPlum, Amethyst = Palette.Hold, Ember = Palette.KombatEmber;

        static readonly Dictionary<string, (string input, string name, string note)[]> Strings = new()
        {
            ["garde"] = new[] {
                ("Schlag · Schlag · Tritt", "Goldkette", "3 Treffer, stößt weg"), ("Tritt · Tritt · Schlag", "Kronenbrecher", "3 Treffer, schleudert hoch"),
                ("vor + Schlag · Schlag", "Hammerfaust", "Überkopf, dann Stoß"), ("runter + Schlag", "Aufwärtshaken", "schleudert hoch"), ("runter + Tritt", "Fußfeger", "tief, wirft um") },
            ["schatten"] = new[] {
                ("Schlag · Tritt · Schlag · Tritt", "Schattenwirbel", "4 Treffer, schleudert hoch"), ("Schlag · Schlag · Schlag", "Rauchstoß", "3 Treffer, stößt weg"),
                ("zurück + Tritt · Tritt", "Nachtsichel", "zweiter Tritt Überkopf"), ("runter + Schlag", "Aufwärtshaken", "schleudert hoch"), ("runter + Tritt", "Schienbeintritt", "tief und schnell") }
        };
        static readonly Dictionary<string, (string input, string name, string note)[]> Specials = new()
        {
            ["garde"] = new[] {
                ("Spezial", "Goldtaler", "Münzwurf"), ("runter + Spezial", "Kronensturz", "steigender Haken, kurz unverwundbar"),
                ("zurück + Spezial", "Goldschild", "fängt einen Treffer und kontert"), ("Super (volle Leiste)", "Goldene Faust", "3 Treffer") },
            ["schatten"] = new[] {
                ("Spezial", "Schattenklinge", "schnelle Wurfklinge"), ("runter + Spezial", "Schattenschritt", "Teleport hinter den Gegner"),
                ("zurück + Spezial", "Sichelrutsch", "tiefer Rutschtritt"), ("Super (volle Leiste)", "Tausend Schatten", "4 Treffer") }
        };
        static readonly Dictionary<string, string> FactionTexts = new()
        {
            ["garde"] = "Schwere Rüstung, harte Treffer, Goldtaler und Konter mit dem Goldschild.",
            ["schatten"] = "Schnell, lange Kombos, Wurfklinge, Teleport und Rutschtritt."
        };
        static readonly Dictionary<int, string> DirNames = new() { [1] = "vor", [2] = "zurück", [3] = "runter", [4] = "hoch" };

        // ---- building ---------------------------------------------------------------------------

        static void Tight(VisualElement e)
        {
            e.style.marginTop = e.style.marginBottom = e.style.marginLeft = e.style.marginRight = 0;
            e.style.paddingTop = e.style.paddingBottom = e.style.paddingLeft = e.style.paddingRight = 0;
        }

        static void Round(VisualElement e, float r) => e.style.borderTopLeftRadius = e.style.borderTopRightRadius = e.style.borderBottomLeftRadius = e.style.borderBottomRightRadius = r;

        static void Border(VisualElement e, float w, Color c)
        {
            e.style.borderTopWidth = e.style.borderBottomWidth = e.style.borderLeftWidth = e.style.borderRightWidth = w;
            e.style.borderTopColor = e.style.borderBottomColor = e.style.borderLeftColor = e.style.borderRightColor = c;
        }

        static VisualElement Div(VisualElement parent, string name = null)
        {
            var e = new VisualElement { name = name, pickingMode = PickingMode.Ignore };
            parent?.Add(e);
            return e;
        }

        Label Text(VisualElement parent, string value, float size, Color color, bool title = false)
        {
            var l = new Label(value) { pickingMode = PickingMode.Ignore };
            Tight(l);
            l.style.fontSize = size; l.style.color = color;
            l.style.whiteSpace = WhiteSpace.Normal;
            if (title && titleFont) l.style.unityFont = titleFont;
            parent.Add(l);
            return l;
        }

        /// <summary>Our layer of the HUD: under the toasts and dialogs of the shared one.</summary>
        void AddLayer(VisualElement e)
        {
            var toast = hud.Root.Q(className: "gsg-toast");
            int at = toast != null ? hud.Root.IndexOf(toast) : hud.Root.childCount;
            hud.Root.Insert(at, e);
        }

        void BuildHud()
        {
            titleFont = Resources.Load<Font>("GSG/Fonts/LilitaOne-Regular");
            // Right thumb: the arc of the web view (Schlag biggest in the corner).
            hud.AddAction("a", Hud.Icon.Fist, "Schlag", Hud.Tone.Gold);
            hud.AddAction("b", Hud.Icon.Kick, "Tritt", Hud.Tone.Pink);
            hud.AddAction("bl", Hud.Icon.Shield, "Block", Hud.Tone.Stone);
            hud.AddAction("sp", Hud.Icon.Spark, "Spezial", Hud.Tone.Cyan);
            hud.AddAction("su", Hud.Icon.Flame, "Super", Hud.Tone.Stone);
            hud.AddAction("th", Hud.Icon.Grab, "Wurf", Hud.Tone.Stone);
            var box = hud.Root.Q("actions");
            if (box != null) { box.style.width = 230; box.style.height = 230; box.style.right = 10; box.style.bottom = 8; }
            Place("a", 80, 6, 6);
            Place("b", 68, 104, 8);
            Place("bl", 64, 12, 104);
            Place("sp", 58, 88, 86);
            Place("su", 50, 168, 76);
            Place("th", 50, 76, 168);
            // The super's ring fills with the meter.
            var super = hud.Root.Q("btn-su");
            if (super != null)
            {
                superRing = Div(super, "super-ring");
                superRing.style.position = Position.Absolute;
                superRing.style.left = superRing.style.top = superRing.style.right = superRing.style.bottom = -7;
                superRing.generateVisualContent += DrawSuperRing;
            }
            BuildPlates();
            BuildAnnouncer();
            BuildMovesButton();
            BuildPick();
            BuildVs();
            BuildFinishHint();
        }

        void Place(string id, float px, float right, float bottom)
        {
            var e = hud.Root.Q("btn-" + id);
            if (e == null) return;
            e.style.position = Position.Absolute;
            e.style.right = right; e.style.bottom = bottom;
            e.style.marginLeft = e.style.marginRight = e.style.marginTop = e.style.marginBottom = 0;
            e.style.width = px; e.style.height = px;
            Round(e, px / 2f);
            var label = e.Q<Label>();
            if (label != null) { label.style.fontSize = px < 60 ? 9 : px < 75 ? 10 : 11; label.style.marginTop = 0; }
            var icon = e.Q(className: "gsg-action__icon");
            if (icon != null) { icon.style.width = px * 0.42f; icon.style.height = px * 0.38f; }
        }

        void DrawSuperRing(MeshGenerationContext ctx)
        {
            var r = superRing.contentRect;
            var p = ctx.painter2D;
            var c = new Vector2(r.width / 2f, r.height / 2f);
            float rad = Mathf.Min(r.width, r.height) / 2f - 2.5f;
            p.lineWidth = 4f; p.lineCap = LineCap.Round;
            p.strokeColor = Palette.WithAlpha(Palette.Paper, 0.25f);
            p.BeginPath(); p.Arc(c, rad, 0f, 360f); p.Stroke();
            if (superCharge <= 0.005f) return;
            p.strokeColor = Palette.Gold;
            p.BeginPath(); p.Arc(c, rad, -90f, -90f + 360f * Mathf.Clamp01(superCharge)); p.Stroke();
        }

        // ---- health plates and the round clock ----------------------------------------------------

        void BuildPlates()
        {
            top = Div(null, "kombat-top");
            top.style.position = Position.Absolute;
            // Both sides clear: the pause button on the left, the app's sound and menu buttons on the right.
            top.style.left = 100; top.style.right = 100; top.style.top = 6;
            top.style.flexDirection = FlexDirection.Row; top.style.alignItems = Align.FlexStart;
            AddLayer(top);
            for (int i = 0; i < 2; i++)
            {
                bool right = i == 1;
                var plate = new Plate { root = Div(top) };
                plate.root.style.flexGrow = 1; plate.root.style.flexBasis = 0;
                plate.root.style.alignItems = right ? Align.FlexEnd : Align.FlexStart;
                var row = Div(plate.root);
                row.style.flexDirection = right ? FlexDirection.RowReverse : FlexDirection.Row; row.style.alignItems = Align.Center;
                row.style.height = 18;
                plate.emblem = Div(row);
                plate.emblem.style.width = 18; plate.emblem.style.height = 18;
                int seat = i;
                plate.emblem.generateVisualContent += ctx => DrawEmblem(ctx, plates[seat].faction, plates[seat].emblem.contentRect, plates[seat].faction == "schatten" ? Amethyst : Palette.Gold);
                var seatName = i < seats.Count ? (seats[i].isPlayer ? "Du" : seats[i].name) : "";
                plate.name = Text(row, seatName, 12, Palette.Paper);
                plate.name.style.marginLeft = plate.name.style.marginRight = 5;
                plate.name.style.whiteSpace = WhiteSpace.NoWrap; plate.name.style.overflow = Overflow.Hidden; plate.name.style.maxWidth = 130;
                plate.name.style.unityTextOutlineWidth = 1f; plate.name.style.unityTextOutlineColor = Plum;
                plate.dots = Div(row);
                plate.dots.style.flexDirection = FlexDirection.Row;
                // Health: a stone frame, the gold fill (ember when low) and a light trail of the damage that catches up.
                var bar = Div(plate.root);
                bar.style.height = 16; bar.style.width = Length.Percent(100); bar.style.marginTop = 2;
                bar.style.backgroundColor = Plum; Round(bar, 4); Border(bar, 2, i < seats.Count && seats[i].isPlayer ? Palette.Own : Palette.Stone2);
                bar.style.overflow = Overflow.Hidden;
                plate.trail = Div(bar);
                plate.fill = Div(bar);
                foreach (var e in new[] { plate.trail, plate.fill })
                {
                    e.style.position = Position.Absolute; e.style.top = 0; e.style.bottom = 0; e.style.width = Length.Percent(100);
                    if (right) e.style.right = 0; else e.style.left = 0;
                }
                plate.trail.style.backgroundColor = Palette.WithAlpha(Palette.Paper, 0.85f);
                plate.fill.style.backgroundColor = Palette.Gold;
                // Super meter under it.
                var meter = Div(plate.root);
                meter.style.height = 5; meter.style.width = Length.Percent(72); meter.style.marginTop = 3;
                meter.style.backgroundColor = Palette.WithAlpha(Plum, 0.85f); Round(meter, 3); meter.style.overflow = Overflow.Hidden;
                plate.meter = Div(meter);
                plate.meter.style.position = Position.Absolute; plate.meter.style.top = 0; plate.meter.style.bottom = 0; plate.meter.style.width = 0;
                if (right) plate.meter.style.right = 0; else plate.meter.style.left = 0;
                plate.meter.style.backgroundColor = Amethyst;
                plates[i] = plate;
                if (i == 0)
                {
                    // The medallion between both plates.
                    var med = Div(top);
                    med.style.width = 58; med.style.height = 52; med.style.marginLeft = med.style.marginRight = 8;
                    med.style.alignItems = Align.Center; med.style.justifyContent = Justify.Center;
                    med.style.backgroundColor = Palette.Glass; Round(med, 14); Border(med, 2, Palette.Gold);
                    clock = Text(med, "60", 24, Palette.Gold, true);
                    clock.style.unityTextAlign = TextAnchor.MiddleCenter; clock.style.height = 26;
                    roundLabel = Text(med, "", 9, Palette.Paper);
                    roundLabel.style.unityTextAlign = TextAnchor.MiddleCenter;
                }
            }
        }

        /// <summary>The faction marks of the web view: the Garde's crown, the Schattenklan's crescent (48 × 48 grid).</summary>
        static void DrawEmblem(MeshGenerationContext ctx, string faction, Rect r, Color color)
        {
            if (faction != "garde" && faction != "schatten") return;
            var p = ctx.painter2D;
            float s = Mathf.Min(r.width, r.height) / 48f;
            Vector2 P(float x, float y) => new Vector2(r.x + x * s, r.y + y * s);
            p.fillColor = color;
            p.BeginPath();
            if (faction == "garde")
            {
                p.MoveTo(P(6, 36)); p.LineTo(P(6, 14)); p.LineTo(P(16, 24)); p.LineTo(P(24, 10)); p.LineTo(P(32, 24)); p.LineTo(P(42, 14)); p.LineTo(P(42, 36));
            }
            else
            {
                p.Arc(P(24f, 24f), 18f * s, 55.4f, 304.6f, ArcDirection.Clockwise);
                p.Arc(P(31.76f, 24f), 15f * s, 279.4f, 80.6f, ArcDirection.CounterClockwise);
            }
            p.ClosePath(); p.Fill();
        }

        void UpdatePlates(float dt)
        {
            for (int i = 0; i < 2 && i < sim.players.Count; i++)
            {
                var plate = plates[i]; var b = sim.players[i];
                if (plate.faction != b.faction) { plate.faction = b.faction; plate.emblem.MarkDirtyRepaint(); }
                float hp = Mathf.Clamp01((float)(b.hp / KombatSim.Hp));
                plate.shownHp = hp;
                // The trail waits a moment, then catches up (at once with reduced motion).
                plate.trailHp = hp > plate.trailHp || Fx.Reduced ? hp : Mathf.MoveTowards(plate.trailHp, hp, dt * 0.45f);
                plate.fill.style.width = Length.Percent(hp * 100f);
                plate.trail.style.width = Length.Percent(plate.trailHp * 100f);
                plate.fill.style.backgroundColor = hp > 0.3f ? Palette.Gold : Ember;
                float meter = Mathf.Clamp01((float)(b.meter / KombatSim.MeterMax));
                plate.meter.style.width = Length.Percent(meter * 100f);
                plate.meter.style.backgroundColor = meter >= 1f ? Palette.Gold : Amethyst;
                if (plate.rounds != b.rounds)
                {
                    plate.rounds = b.rounds;
                    plate.dots.Clear();
                    for (int k = 0; k < KombatSim.Wins; k++)
                    {
                        var dot = Div(plate.dots);
                        dot.style.width = dot.style.height = 9; dot.style.marginLeft = dot.style.marginRight = 2;
                        Round(dot, 4.5f); Border(dot, 1.5f, Palette.Gold);
                        dot.style.backgroundColor = k < b.rounds ? Palette.Gold : Palette.WithAlpha(Plum, 0.8f);
                    }
                }
                if (sim.gone[i]) plate.name.text = (i < seats.Count ? seats[i].name : "") + " · weg";
            }
            double now = sim.time;
            int left = sim.phase switch
            {
                "fight" => Mathf.Max(0, Mathf.CeilToInt((float)((KombatSim.RoundMs - (now - sim.roundStart)) / 1000.0))),
                "select" => Mathf.Max(0, Mathf.CeilToInt((float)((KombatSim.SelectMs - (now - sim.phaseAt)) / 1000.0))),
                "intro" or "vs" => (int)(KombatSim.RoundMs / 1000),
                _ => -1
            };
            if (left >= 0) clock.text = left.ToString();
            clock.style.color = sim.phase == "fight" && left <= 10 ? Ember : Palette.Gold;
            roundLabel.text = sim.phase == "select" ? "Wahl" : sim.round > 0 ? $"Runde {sim.round}" : "";
            top.style.display = hud.HasOverlay ? DisplayStyle.None : DisplayStyle.Flex;
        }

        // ---- announcer and short notes ------------------------------------------------------------

        void BuildAnnouncer()
        {
            var layer = Div(null, "kombat-announce");
            layer.style.position = Position.Absolute; layer.style.left = 0; layer.style.right = 0; layer.style.top = Length.Percent(26);
            layer.style.alignItems = Align.Center;
            AddLayer(layer);
            announce = Text(layer, "", 56, Palette.Paper, true);
            announce.style.unityTextAlign = TextAnchor.MiddleCenter;
            announce.style.unityTextOutlineWidth = 3f; announce.style.unityTextOutlineColor = Plum;
            announce.style.whiteSpace = WhiteSpace.NoWrap;
            announceSub = Text(layer, "", 14, Palette.Paper);
            announceSub.style.backgroundColor = Palette.Glass; Round(announceSub, 12);
            announceSub.style.paddingLeft = announceSub.style.paddingRight = 12; announceSub.style.paddingTop = announceSub.style.paddingBottom = 4;
            announceSub.style.marginTop = 6; announceSub.style.unityTextAlign = TextAnchor.MiddleCenter;
            announceSub.style.display = DisplayStyle.None;
            var notes = Div(null, "kombat-note");
            notes.style.position = Position.Absolute; notes.style.left = 0; notes.style.right = 0; notes.style.top = 76;
            notes.style.alignItems = Align.Center;
            AddLayer(notes);
            note = Text(notes, "", 18, Palette.Gold, true);
            note.style.unityTextOutlineWidth = 2f; note.style.unityTextOutlineColor = Plum;
            note.style.opacity = 0f;
        }

        /// <summary>A short note under the bars: combo names, "Konter!", "Ausgebrochen!".</summary>
        void Callout(string text, string sub, Color color, float seconds, bool small = false)
        {
            note.text = string.IsNullOrEmpty(sub) ? text : $"{text} · {sub}";
            note.style.color = color;
            note.style.opacity = 1f;
            noteUntil = Time.unscaledTime + seconds;
            if (!Fx.Reduced) StartCoroutine(Ease.Tween(0.25f, k => note.style.scale = new Scale(Vector3.one * Mathf.LerpUnclamped(0.6f, 1f, k)), Ease.OutBack));
        }

        string Who(string id) => id == null ? "" : Seat(id) == me ? "Du" : Seat(id) >= 0 ? seats[Seat(id)].name : "?";

        /// <summary>The big call of the current phase (as the web view's announcer).</summary>
        void UpdateAnnouncer()
        {
            double age = sim.time - sim.phaseAt;
            string text = "", sub = "", key; Color color = Palette.Paper;
            switch (sim.phase)
            {
                case "intro":
                    bool last = sim.players.All(p => p.rounds == KombatSim.Wins - 1);
                    if (age < KombatSim.FightCall) text = last ? "Letzte Runde" : $"Runde {sim.round}";
                    else { text = "FIGHT!"; color = Palette.Gold; }
                    break;
                case "fight": if (age < 450) { text = "FIGHT!"; color = Palette.Gold; } break;
                case "ko":
                    text = sim.roundEnd == "time" ? "Zeit!" : "K.O."; color = Ember;
                    if (age > 800) sub = string.IsNullOrEmpty(sim.roundWinner) ? "Unentschieden"
                        : $"{Who(sim.roundWinner)} {(Seat(sim.roundWinner) == me ? "gewinnst" : "gewinnt")} die Runde{(sim.flawless ? " · makellos" : "")}";
                    break;
                case "finish":
                    if (sim.phaseAt < 0) { text = sim.roundEnd == "time" ? "Zeit!" : "K.O."; color = Ember; }
                    else { text = "FINISH IT!"; color = Ember; if (age >= 1600) text = ""; }
                    break;
                case "fatality":
                {
                    bool garde = sim.winner != null && sim.players[Mathf.Max(0, Seat(sim.winner))].Faction == "garde";
                    float show = garde ? StatueAt - 200f : 2700f;
                    if (age >= show || Fx.Reduced) { text = "FATALITY"; color = Palette.Gold; sub = KombatSim.Fatalities[garde ? "garde" : "schatten"].name; }
                    break;
                }
                case "end":
                    if (sim.finisher == "fatality") { text = "FATALITY"; color = Palette.Gold; }
                    else if (sim.winner != null) text = sim.finisher == "hit" ? "Erledigt!" : "Sieg";
                    sub = sim.winner != null ? $"{Who(sim.winner)} {(Seat(sim.winner) == me ? "gewinnst" : "gewinnt")} den Kampf" : "Unentschieden";
                    break;
            }
            // During "FINISH IT!" the call shrinks to a line under the bars after its first moment.
            if (sim.phase == "finish" && sim.phaseAt >= 0 && age >= 1600) { text = ""; if (note.style.opacity.value < 0.5f || Time.unscaledTime > noteUntil) { note.text = "FINISH IT!"; note.style.color = Ember; note.style.opacity = 1f; noteUntil = Time.unscaledTime + 0.2f; } }
            key = text + "|" + sub;
            if (key != announceKey)
            {
                bool popped = text != "" && text != announce.text;
                announceKey = key;
                announce.text = text; announce.style.color = color;
                announceSub.text = sub; announceSub.style.display = sub == "" ? DisplayStyle.None : DisplayStyle.Flex;
                if (popped && !Fx.Reduced) StartCoroutine(Ease.Tween(0.3f, k => announce.style.scale = new Scale(Vector3.one * Mathf.LerpUnclamped(1.6f, 1f, k)), Ease.OutBack));
                else announce.style.scale = new Scale(Vector3.one);
            }
            if (Time.unscaledTime > noteUntil && note.style.opacity.value > 0f) note.style.opacity = Mathf.Max(0f, note.style.opacity.value - Time.unscaledDeltaTime * 4f);
        }

        // ---- move list ----------------------------------------------------------------------------

        void BuildMovesButton()
        {
            movesButton = new VisualElement { name = "kombat-moves-toggle" };
            movesButton.style.position = Position.Absolute; movesButton.style.left = 10; movesButton.style.top = 66;
            movesButton.style.height = 44; movesButton.style.paddingLeft = movesButton.style.paddingRight = 14;
            movesButton.style.justifyContent = Justify.Center;
            movesButton.style.backgroundColor = Palette.Stone2; Round(movesButton, 22); Border(movesButton, 2, Palette.Ink);
            movesButton.style.borderBottomWidth = 4;
            Text(movesButton, "Kombos", 13, Palette.Paper);
            AddLayer(movesButton);
            hud.Tap(movesButton, () => { Sfx.Play("click"); ShowMoves(moves == null); });
        }

        void ShowMoves(bool on)
        {
            if (moves != null) { hud.Untap(moves); moves.RemoveFromHierarchy(); moves = null; }
            if (!on || Own == null) return;
            string faction = Own.Faction;
            moves = new VisualElement { name = "kombat-moves" };
            moves.AddToClassList("gsg-block");
            moves.style.position = Position.Absolute; moves.style.left = Length.Percent(12); moves.style.right = Length.Percent(12);
            moves.style.top = 64; moves.style.bottom = 10;
            moves.style.backgroundColor = Palette.Paper; Round(moves, 16); Border(moves, 3, Palette.Ink); moves.style.borderBottomWidth = 6;
            moves.style.paddingLeft = moves.style.paddingRight = 16; moves.style.paddingTop = 8; moves.style.paddingBottom = 8;
            moves.pickingMode = PickingMode.Position;
            var head = Div(moves);
            head.style.flexDirection = FlexDirection.Row; head.style.alignItems = Align.Center; head.style.justifyContent = Justify.SpaceBetween;
            Text(head, KombatSim.FactionNames[faction], 22, Palette.Ink, true);
            var close = new VisualElement();
            close.style.height = 44; close.style.paddingLeft = close.style.paddingRight = 14; close.style.justifyContent = Justify.Center;
            close.style.backgroundColor = Palette.Gold; Round(close, 22); Border(close, 2, Palette.Ink);
            Text(close, "Schließen", 13, Palette.Ink);
            head.Add(close);
            hud.Tap(close, () => { Sfx.Play("click"); ShowMoves(false); });
            Text(moves, "„vor“ heißt zum Gegenüber, „zurück“ weg. Tasten im Takt drücken.", 11, Palette.Stone2);
            var cols = Div(moves);
            cols.style.flexDirection = FlexDirection.Row; cols.style.flexGrow = 1; cols.style.marginTop = 4;
            var a = Div(cols); a.style.flexGrow = 1; a.style.flexBasis = 0; a.style.marginRight = 12;
            var b = Div(cols); b.style.flexGrow = 1; b.style.flexBasis = 0;
            void Heading(VisualElement col, string t) { var h = Text(col, t, 14, Palette.Ink, true); h.style.marginTop = 4; }
            void Row(VisualElement col, string input, string name, string what)
            {
                var r = Div(col);
                r.style.marginTop = 2;
                var line = Text(r, $"<b>{name}</b>  {input}", 12, Palette.Ink);
                line.enableRichText = true;
                Text(r, what, 10, Palette.Stone2);
            }
            Heading(a, "Kombos");
            foreach (var e in Strings[faction]) Row(a, e.input, e.name, e.note);
            Heading(b, "Spezial");
            foreach (var e in Specials[faction]) Row(b, e.input, e.name, e.note);
            var fat = KombatSim.Fatalities[faction];
            Heading(b, "Fatality");
            Row(b, string.Join(" · ", fat.seq.Select(d => DirNames[d])) + " + " + (fat.button == "a" ? "Schlag" : "Tritt"), fat.name,
                (fat.range == "nah" ? "nah dran" : "mit mindestens drei Metern Abstand") + ", nach FINISH IT!");
            Heading(b, "Allgemein");
            Row(b, "Block halten", "Block", "tief nur geduckt, Überkopf nur stehend");
            Row(b, "Block tippen", "Ausbrechen", "in einer gegnerischen Kombo, kostet die halbe Leiste");
            Row(b, "Wurf", "Wurf", "packt aus der Nähe, auch durch den Block");
            AddLayer(moves);
            movesFaction = faction;
        }

        // ---- faction pick and VS ------------------------------------------------------------------

        void BuildPick()
        {
            pick = new VisualElement { name = "kombat-pick" };
            pick.AddToClassList("gsg-block");
            pick.pickingMode = PickingMode.Position;
            pick.style.position = Position.Absolute; pick.style.left = pick.style.right = pick.style.top = pick.style.bottom = 0;
            pick.style.backgroundColor = Palette.WithAlpha(Plum, 0.82f);
            pick.style.alignItems = Align.Center; pick.style.justifyContent = Justify.Center;
            var title = Text(pick, "Wähle deine Fraktion", 26, Palette.Paper, true);
            title.style.marginBottom = 8;
            var row = Div(pick);
            row.style.flexDirection = FlexDirection.Row; row.style.justifyContent = Justify.Center;
            string[] factions = { "garde", "schatten" };
            for (int i = 0; i < 2; i++)
            {
                string faction = factions[i];
                bool garde = faction == "garde";
                var card = new VisualElement { name = "kombat-card-" + faction };
                card.style.width = 270; card.style.marginLeft = card.style.marginRight = 8;
                card.style.paddingLeft = card.style.paddingRight = 12; card.style.paddingTop = 8; card.style.paddingBottom = 10;
                card.style.backgroundColor = garde ? Palette.Gold : Palette.KombatShadowMid;
                Round(card, 16); Border(card, 3, garde ? Palette.KombatBronze : Amethyst); card.style.borderBottomWidth = 6;
                card.style.alignItems = Align.Center;
                var ink = garde ? Palette.Ink : Palette.Paper;
                var emblem = Div(card);
                emblem.style.width = 40; emblem.style.height = 40;
                emblem.generateVisualContent += ctx => DrawEmblem(ctx, faction, emblem.contentRect, garde ? Palette.KombatBronze : Amethyst);
                var name = Text(card, KombatSim.FactionNames[faction], 22, ink, true);
                name.style.unityTextAlign = TextAnchor.MiddleCenter;
                var text = Text(card, FactionTexts[faction], 12, ink);
                text.style.unityTextAlign = TextAnchor.MiddleCenter; text.style.marginTop = 2;
                var list = Div(card);
                list.style.marginTop = 6; list.style.alignSelf = Align.Stretch;
                foreach (var e in Strings[faction].Take(2).Concat(Specials[faction].Take(2)))
                {
                    var l = Text(list, $"<b>{e.name}</b>  {e.input}", 11, ink);
                    l.enableRichText = true;
                }
                var fat = Text(card, $"Fatality „{KombatSim.Fatalities[faction].name}“", 11, garde ? Palette.KombatBronzeDeep : Amethyst);
                fat.style.marginTop = 6;
                pickTags[i] = Text(card, "Gewählt ✓", 13, ink, true);
                pickTags[i].style.display = DisplayStyle.None;
                pickTags[i].style.marginTop = 4;
                row.Add(card);
                pickCards[i] = card;
                hud.Tap(card, () => PickFaction(faction));
            }
            pickStatus = Text(pick, "", 13, Palette.Paper);
            pickStatus.style.marginTop = 10; pickStatus.style.unityTextAlign = TextAnchor.MiddleCenter;
            pick.style.display = DisplayStyle.None;
            AddLayer(pick);
        }

        void BuildVs()
        {
            vs = new VisualElement { name = "kombat-vs", pickingMode = PickingMode.Ignore };
            vs.style.position = Position.Absolute; vs.style.left = vs.style.right = vs.style.top = vs.style.bottom = 0;
            vs.style.flexDirection = FlexDirection.Row;
            vs.style.display = DisplayStyle.None;
            AddLayer(vs);
        }

        float vsShown = -1f;

        void FillVs()
        {
            vs.Clear();
            for (int i = 0; i < 2; i++)
            {
                var b = sim.players[i];
                bool garde = b.Faction == "garde";
                var half = Div(vs);
                half.style.flexGrow = 1; half.style.flexBasis = 0;
                half.style.backgroundColor = garde ? Palette.Gold : Palette.KombatShadowMid;
                half.style.alignItems = Align.Center; half.style.justifyContent = Justify.Center;
                Border(half, 0, Palette.Ink);
                if (i == 0) { half.style.borderRightWidth = 4; half.style.borderRightColor = Palette.Ink; }
                var emblem = Div(half);
                emblem.style.width = 64; emblem.style.height = 64;
                string faction = b.Faction;
                emblem.generateVisualContent += ctx => DrawEmblem(ctx, faction, emblem.contentRect, garde ? Palette.KombatBronze : Amethyst);
                Text(half, KombatSim.FactionNames[b.Faction], 30, garde ? Palette.Ink : Palette.Paper, true);
                Text(half, i < seats.Count ? (seats[i].isPlayer ? "Du" : seats[i].name) : "", 15, garde ? Palette.Ink : Palette.Paper);
                if (!Fx.Reduced)
                {
                    float from = i == 0 ? -1f : 1f;
                    StartCoroutine(Ease.Tween(0.38f, k => half.style.translate = new Translate(Length.Percent(from * 100f * (1f - k)), 0), Ease.OutCubic));
                }
            }
            var mid = Div(vs);
            mid.style.position = Position.Absolute; mid.style.left = 0; mid.style.right = 0; mid.style.top = 0; mid.style.bottom = 0;
            mid.style.alignItems = Align.Center; mid.style.justifyContent = Justify.Center;
            var word = Text(mid, "VS", 84, Palette.Paper, true);
            word.style.unityTextOutlineWidth = 4f; word.style.unityTextOutlineColor = Plum;
        }

        // ---- fatality hint ------------------------------------------------------------------------

        void BuildFinishHint()
        {
            finishHint = Div(null, "kombat-finish");
            finishHint.style.position = Position.Absolute; finishHint.style.left = 8; finishHint.style.right = 236; finishHint.style.top = 100; // clear of the thumb arc
            finishHint.style.alignItems = Align.Center;
            var card = Div(finishHint);
            card.style.backgroundColor = Palette.Glass; Round(card, 14); Border(card, 2, Palette.Gold);
            card.style.paddingLeft = card.style.paddingRight = 14; card.style.paddingTop = 5; card.style.paddingBottom = 5;
            // One row (input, then the distance check), so the card stays above both fighters' heads;
            // narrow screens wrap the distance check under the input.
            card.style.flexDirection = FlexDirection.Row; card.style.alignItems = Align.Center;
            card.style.flexWrap = Wrap.Wrap; card.style.justifyContent = Justify.Center; card.style.maxWidth = Length.Percent(100);
            finishArrows = Div(card);
            finishArrows.style.flexDirection = FlexDirection.Row; finishArrows.style.alignItems = Align.Center;
            finishRange = Text(card, "", 12, Palette.Paper);
            finishRange.style.marginLeft = 12;
            finishHint.style.display = DisplayStyle.None;
            AddLayer(finishHint);
        }

        /// <summary>Arrows for the fatality input as the own fighter faces now; filled ones are entered.</summary>
        void FillFinishHint(Kombatant b)
        {
            finishArrows.Clear();
            var def = KombatSim.Fatalities[b.Faction];
            Text(finishArrows, def.name, 16, Palette.Gold, true).style.marginRight = 10;
            for (int i = 0; i < def.seq.Length; i++)
            {
                int d = def.seq[i];
                var key = Div(finishArrows);
                key.name = "pfeil";
                key.style.width = key.style.height = 34; key.style.marginLeft = key.style.marginRight = 3;
                Round(key, 8); Border(key, 2, Palette.Gold);
                // Screen direction: forward is towards the opponent.
                float angle = d == 3 ? 90f : d == 4 ? -90f : (d == 1) == (b.face == 1) ? 0f : 180f;
                key.generateVisualContent += ctx => DrawArrow(ctx, key.contentRect, angle, key.userData is bool done && done ? Palette.Ink : Palette.Gold);
            }
            var button = Text(finishArrows, "+ " + (def.button == "a" ? "Schlag" : "Tritt"), 15, Palette.Paper, true);
            button.style.marginLeft = 8;
            finishFaction = b.Faction;
            lastFace = b.face;
        }

        static void DrawArrow(MeshGenerationContext ctx, Rect r, float angle, Color color)
        {
            var p = ctx.painter2D;
            var c = new Vector2(r.width / 2f, r.height / 2f);
            var d = new Vector2(Mathf.Cos(angle * Mathf.Deg2Rad), Mathf.Sin(angle * Mathf.Deg2Rad));
            var n = new Vector2(-d.y, d.x);
            float len = Mathf.Min(r.width, r.height) * 0.32f;
            p.strokeColor = color; p.lineWidth = 3.5f; p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
            p.BeginPath(); p.MoveTo(c - d * len); p.LineTo(c + d * len); p.Stroke();
            p.BeginPath(); p.MoveTo(c + d * len - d * len * 0.6f + n * len * 0.55f); p.LineTo(c + d * len); p.LineTo(c + d * len - d * len * 0.6f - n * len * 0.55f); p.Stroke();
        }

        void UpdateFinishHint()
        {
            var own = Own;
            bool on = own != null && sim.phase == "finish" && sim.winner == own.id && sim.phaseAt >= 0;
            finishHint.style.display = on ? DisplayStyle.Flex : DisplayStyle.None;
            if (!on) return;
            if (finishFaction != own.Faction || lastFace != own.face || finishArrows.childCount == 0) FillFinishHint(own);
            var def = KombatSim.Fatalities[own.Faction];
            var opp = sim.OpponentOf(own.id);
            // How much of the sequence is entered (the newest directions match its start).
            var recent = own.hist.Where(h => sim.time - h.at <= KombatSim.HistoryMs).Select(h => h.d).ToList();
            int done = 0;
            for (int k = Mathf.Min(def.seq.Length, recent.Count); k > 0; k--)
            {
                bool match = true;
                for (int i = 0; i < k; i++) if (recent[recent.Count - k + i] != def.seq[i]) { match = false; break; }
                if (match) { done = k; break; }
            }
            int index = 0;
            foreach (var key in finishArrows.Children().Where(e => e.name == "pfeil"))
            {
                bool filled = index++ < done;
                if (!(key.userData is bool was) || was != filled)
                {
                    key.userData = filled;
                    key.style.backgroundColor = filled ? Palette.Gold : Palette.WithAlpha(Plum, 0.6f);
                    key.MarkDirtyRepaint();
                }
            }
            double dist = opp != null ? System.Math.Abs(opp.x - own.x) : 0;
            bool inRange = dist >= def.min && dist <= def.max;
            finishRange.text = inRange ? "Abstand passt ✓" : def.range == "nah" ? "Näher heran" : "Mehr Abstand";
            finishRange.style.color = inRange ? Palette.TileSafe : Palette.Paper;
        }

        // ---- per frame ----------------------------------------------------------------------------

        void UpdateHud(float dt)
        {
            UpdatePlates(dt);
            UpdateAnnouncer();
            UpdateFinishHint();
            var own = Own;
            // Faction pick: the cards while the pick runs; the own choice is marked, the other one dims.
            bool picking = sim.phase == "select" && me >= 0 && (phase == Phase.Play || Online);
            pick.style.display = picking && !hud.HasOverlay ? DisplayStyle.Flex : DisplayStyle.None;
            if (picking)
            {
                string mine = own.faction;
                for (int i = 0; i < 2; i++)
                {
                    string faction = i == 0 ? "garde" : "schatten";
                    pickTags[i].style.display = mine == faction ? DisplayStyle.Flex : DisplayStyle.None;
                    pickCards[i].style.opacity = mine != "" && mine != faction ? 0.4f : 1f;
                }
                var other = sim.OpponentOf(own.id);
                int left = Mathf.Max(0, Mathf.CeilToInt((float)((KombatSim.SelectMs - (sim.time - sim.phaseAt)) / 1000.0)));
                pickStatus.text = (other != null && other.faction != "" ? $"Gegenüber: {KombatSim.FactionNames[other.faction]}" : "Dein Gegenüber wählt noch …") + $" · noch {left} s, danach entscheidet der Zufall";
            }
            bool showVs = sim.phase == "vs";
            if (showVs && vsShown < 0f) { FillVs(); vsShown = Time.unscaledTime; }
            if (!showVs) vsShown = -1f;
            vs.style.display = showVs && !hud.HasOverlay ? DisplayStyle.Flex : DisplayStyle.None;
            // The pick cards and the VS board take the whole frame; the plates come back with the first round.
            top.style.display = (picking || showVs) && !hud.HasOverlay ? DisplayStyle.None : DisplayStyle.Flex;

            // Controls: shown from the first round, usable while the own fighter takes input.
            if (phase == Phase.Play || Online) hud.SetControlsVisible(ControlsVisible && phase == Phase.Play);
            bool controlled = Controlled;
            foreach (var id in new[] { "a", "b", "bl", "sp", "th" }) hud.SetActionEnabled(id, controlled);
            if (own != null)
            {
                float charge = Mathf.Clamp01((float)(own.meter / KombatSim.MeterMax));
                bool ready = charge >= 1f;
                hud.SetActionEnabled("su", controlled && ready);
                var super = hud.Root.Q("btn-su");
                if (super != null) { super.EnableInClassList("gsg-action--gold", ready); super.EnableInClassList("gsg-action--stone", !ready); }
                if (Mathf.Abs(charge - superCharge) > 0.004f) { superCharge = charge; superRing?.MarkDirtyRepaint(); }
            }
            // In the finish the hint shows the Fatality input; the list stays closed.
            movesButton.style.display = ControlsVisible && phase == Phase.Play && own != null && own.faction != "" && sim.phase != "finish" && !hud.HasOverlay ? DisplayStyle.Flex : DisplayStyle.None;
            if (moves != null && (own == null || movesFaction != own.Faction || hud.HasOverlay || sim.phase == "finish" || sim.phase == "fatality" || sim.phase == "end")) ShowMoves(false);
        }
    }
}

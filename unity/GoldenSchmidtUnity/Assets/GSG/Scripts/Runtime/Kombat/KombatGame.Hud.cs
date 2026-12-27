using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Kombat
{
    /// <summary>
    /// Golden Kombat's own HUD on top of the shared one (held sideways): health and super bars with
    /// round marks left and right of the round clock, the thumb arc (Angriff, Sprung, Block held,
    /// Spezial, Ulti, Wurf), the faction pick, the VS cards, the move list, the fatality hint and the
    /// announcer ("Runde 1", "Los!", "K.O.", "FINISH IT!", "FATALITY"). Texts as in the web view.
    /// </summary>
    public partial class KombatGame
    {
        class Plate
        {
            public VisualElement root, fill, trail, meter, emblem, dots;
            public Label name, state;
            public float shownHp = 1f, trailHp = 1f;
            /// <summary>When a dodge last filled the meter.</summary>
            public float pushed = -9f;
            public string faction = "-";
            public int rounds = -1;
        }

        readonly Plate[] plates = new Plate[2];
        VisualElement top, pick, vs, moves, finishHint, superRing, movesButton;
        Label clock, roundLabel, announce, announceSub, note, pickStatus, finishRange, finishCall;
        readonly VisualElement[] pickCards = new VisualElement[KombatSim.Factions.Length];
        readonly Label[] pickTags = new Label[KombatSim.Factions.Length];
        Label pickTitle;
        VisualElement finishArrows;
        Font titleFont;
        string announceKey = "", movesFaction = "", finishFaction = "";
        float noteUntil, superCharge;
        int lastFace, movesPage;
        /// <summary>Side the arrows of the lists point to as "vor", and the arrows that turn with it.</summary>
        int listFace = 1;
        readonly List<VisualElement> listArrows = new();
        Label movesHint;

        static readonly Color Plum = Palette.KombatPlum, Amethyst = Palette.Hold, Ember = Palette.KombatEmber;

        Dictionary<string, (string input, string name, string note)[]> Strings => V2 ? KombatSim.DirectionalStrings : KombatSim.Strings;
        string FinishButton(string button) => V2 ? (button == "a" ? "Angriff" : "Spezial") : (button == "a" ? "Schlag" : "Tritt");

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
            if (OnTV) { console.FightLayer.Add(e); return; }
            var toast = hud.Root.Q(className: "gsg-toast");
            int at = toast != null ? hud.Root.IndexOf(toast) : hud.Root.childCount;
            hud.Root.Insert(at, e);
        }

        void BuildHud()
        {
            titleFont = Resources.Load<Font>("GSG/Fonts/LilitaOne-Regular");
            if (!OnTV) BuildTouch();
            BuildPlates();
            BuildAnnouncer();
            if (!OnTV) { BuildMovesButton(); BuildPick(); }
            BuildVs();
            BuildFinishHint();
        }

        void BuildTouch()
        {
            // Same positions for both layouts. The two primary buttons change with the layout,
            // Wurf on the right edge, Ulti on the bottom edge; joystick or direction keys on the left.
            hud.UseFightControls();
            hud.AddFightAction("a", Hud.Icon.Fist, V2 ? "Angriff" : "Schlag", Hud.Tone.Gold, Hud.FightSlot.Main);
            hud.AddFightAction("b", V2 ? Hud.Icon.Jump : Hud.Icon.Kick, V2 ? "Sprung" : "Tritt", V2 ? Hud.Tone.Cyan : Hud.Tone.Pink, Hud.FightSlot.Left);
            hud.AddFightAction("sp", Hud.Icon.Spark, "Spezial", Hud.Tone.Cyan, Hud.FightSlot.Diag);
            hud.AddFightAction("bl", Hud.Icon.Shield, "Block", Hud.Tone.Stone, Hud.FightSlot.Up);
            hud.AddFightAction("th", Hud.Icon.Grab, "Wurf", Hud.Tone.Stone, Hud.FightSlot.EdgeUp);
            hud.AddFightAction("su", Hud.Icon.Flame, "Ulti", Hud.Tone.Stone, Hud.FightSlot.EdgeLeft);
            // The super's ring fills with the meter.
            var super = hud.Root.Q("btn-su");
            if (super != null)
            {
                superRing = Div(super, "super-ring");
                superRing.style.position = Position.Absolute;
                superRing.style.left = superRing.style.top = superRing.style.right = superRing.style.bottom = -7;
                superRing.generateVisualContent += DrawSuperRing;
            }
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
            top.style.left = top.style.right = OnTV ? 50 : 100; top.style.top = OnTV ? 27 : 6;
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
                row.style.height = OnTV ? 22 : 18;
                if (OnTV)
                {
                    // Keep the names legible as the camera moves past the bright banners.
                    row.style.backgroundColor = Palette.WithAlpha(Plum, .91f);
                    row.style.paddingLeft = row.style.paddingRight = 7;
                    Round(row, 6);
                }
                plate.emblem = Div(row);
                plate.emblem.style.width = 18; plate.emblem.style.height = 18;
                int seat = i;
                plate.emblem.generateVisualContent += ctx => DrawEmblem(ctx, plates[seat].faction, plates[seat].emblem.contentRect, LookOf(plates[seat].faction).glow);
                var seatName = OnTV ? console.Flow.Label(i) + " · " + seats[i].name : i < seats.Count ? (seats[i].isPlayer ? "Du" : seats[i].name) : "";
                plate.name = Text(row, seatName, OnTV ? 15 : 12, Palette.Paper);
                plate.name.style.marginLeft = plate.name.style.marginRight = 5;
                plate.name.style.whiteSpace = WhiteSpace.NoWrap; plate.name.style.overflow = Overflow.Hidden; plate.name.style.maxWidth = OnTV ? 265 : 130;
                plate.name.style.unityTextOutlineWidth = 1f; plate.name.style.unityTextOutlineColor = Plum;
                plate.dots = Div(row);
                plate.dots.style.flexDirection = FlexDirection.Row;
                // Health: a stone frame, the gold fill (ember when low) and a light trail of the damage that catches up.
                var bar = Div(plate.root);
                bar.style.height = 16; bar.style.width = Length.Percent(100); bar.style.marginTop = 2;
                bar.style.backgroundColor = Plum; Round(bar, 4); Border(bar, 2, OnTV ? seats[i].Color : i < seats.Count && seats[i].isPlayer ? Palette.Own : Palette.Stone2);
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
                // Ulti meter under it.
                var meter = Div(plate.root);
                meter.style.height = 5; meter.style.width = Length.Percent(72); meter.style.marginTop = 3;
                meter.style.backgroundColor = Palette.WithAlpha(Plum, 0.85f); Round(meter, 3); meter.style.overflow = Overflow.Hidden;
                plate.meter = Div(meter);
                plate.meter.style.position = Position.Absolute; plate.meter.style.top = 0; plate.meter.style.bottom = 0; plate.meter.style.width = 0;
                if (right) plate.meter.style.right = 0; else plate.meter.style.left = 0;
                plate.meter.style.backgroundColor = Amethyst;
                // Cut into thirds: one of them boosts a special.
                for (int k = 1; k <= 2; k++)
                {
                    var cut = Div(meter);
                    cut.style.position = Position.Absolute; cut.style.top = 0; cut.style.bottom = 0; cut.style.width = 2; cut.style.backgroundColor = Plum;
                    var at = Length.Percent((float)(k * KombatSim.BoostCost));
                    if (right) cut.style.right = at; else cut.style.left = at;
                }
                // Out of the flow, so the plate never grows: what the super is ready with.
                plate.state = Text(plate.root, "", 10, Palette.Gold);
                plate.state.style.position = Position.Absolute; plate.state.style.bottom = -5; // Level with the meter, clear of the health bar.
                plate.state.style.unityTextOutlineWidth = 1f; plate.state.style.unityTextOutlineColor = Plum;
                if (right) plate.state.style.left = 4; else plate.state.style.right = 4;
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

        void UpdatePlates(float dt)
        {
            for (int i = 0; i < 2 && i < sim.players.Count; i++)
            {
                var plate = plates[i]; var b = sim.players[i];
                if (plate.faction != b.faction) { plate.faction = b.faction; plate.emblem.MarkDirtyRepaint(); ShowBanners(); }
                float hp = Mathf.Clamp01((float)(b.hp / KombatSim.Hp));
                plate.shownHp = hp;
                // The trail waits a moment, then catches up (at once with reduced motion).
                plate.trailHp = hp > plate.trailHp || Fx.Reduced ? hp : Mathf.MoveTowards(plate.trailHp, hp, dt * 0.45f);
                plate.fill.style.width = Length.Percent(hp * 100f);
                plate.trail.style.width = Length.Percent(plate.trailHp * 100f);
                plate.fill.style.backgroundColor = hp > 0.3f ? Palette.Gold : Ember;
                float meter = Mathf.Clamp01((float)(b.meter / KombatSim.MeterMax));
                plate.meter.style.width = Length.Percent(meter * 100f);
                float push = Mathf.Clamp01(1f - (Time.unscaledTime - plate.pushed) / 0.9f);
                plate.meter.style.backgroundColor = Color.Lerp(meter >= 1f ? Palette.Gold : b.hp < KombatSim.ComebackHp ? Ember : Amethyst, Palette.Paper, push);
                string state = meter >= 1f ? "Ulti" : "";
                if (plate.state.text != state) plate.state.text = state;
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
            top.style.display = !OnTV && hud.HasOverlay ? DisplayStyle.None : DisplayStyle.Flex;
        }

        // ---- announcer and short notes ------------------------------------------------------------

        void BuildAnnouncer()
        {
            var layer = Div(null, "kombat-announce");
            layer.style.position = Position.Absolute; layer.style.left = 0; layer.style.right = 0; layer.style.top = OnTV ? 89 : 61;
            layer.style.alignItems = Align.Center;
            AddLayer(layer);
            announce = Text(layer, "", 27, Palette.Paper, true);
            announce.style.unityTextAlign = TextAnchor.MiddleCenter;
            announce.style.unityTextOutlineWidth = 2f; announce.style.unityTextOutlineColor = Plum;
            announce.style.whiteSpace = WhiteSpace.NoWrap;
            announceSub = Text(layer, "", 14, Palette.Paper);
            announceSub.style.backgroundColor = Palette.Glass; Round(announceSub, 12);
            announceSub.style.paddingLeft = announceSub.style.paddingRight = 12; announceSub.style.paddingTop = announceSub.style.paddingBottom = 4;
            announceSub.style.marginTop = 6; announceSub.style.unityTextAlign = TextAnchor.MiddleCenter;
            announceSub.style.display = DisplayStyle.None;
            var notes = Div(null, "kombat-note");
            notes.style.position = Position.Absolute; notes.style.left = 0; notes.style.right = 0; notes.style.top = OnTV ? 96 : 76;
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
                    else if (age >= KombatSim.IntroMs - 400) { text = "Los!"; color = Palette.Gold; }
                    break;
                case "fight": break; // The field is clear from the first controllable frame.
                case "ko":
                    if (age < 700) { text = sim.roundEnd == "time" ? "Zeit!" : "K.O."; color = Ember; }
                    if (age >= 700) sub = string.IsNullOrEmpty(sim.roundWinner) ? "Unentschieden"
                        : $"{Who(sim.roundWinner)} {(Seat(sim.roundWinner) == me ? "gewinnst" : "gewinnt")} die Runde{(sim.flawless ? " · makellos" : "")}";
                    break;
                case "finish":
                    if (sim.phaseAt < 0) { text = sim.roundEnd == "time" ? "Zeit!" : "K.O."; color = Ember; }
                    else if (age < 800 && !OnTV && Own?.id != sim.winner) { text = "FINISH IT!"; color = Ember; }
                    break;
                case "fatality":
                {
                    var scene = sim.Finisher();
                    double show = scene?.id == "statue" ? 6413f : scene?.id == "galgen" ? 6050f : scene?.id == "nagel" ? NailSlide + NailStrike.blows[3] + 250f : 2700f;
                    if (age >= show || Fx.Reduced) { text = "FATALITY"; color = Palette.Gold; sub = scene?.name ?? ""; }
                    break;
                }
                case "end":
                    if (sim.finisher == "fatality") { text = "FATALITY"; color = Palette.Gold; }
                    else if (sim.winner != null) text = sim.finisher == "hit" ? "Erledigt!" : "Sieg";
                    sub = sim.winner != null ? $"{Who(sim.winner)} {(Seat(sim.winner) == me ? "gewinnst" : "gewinnt")} den Kampf" : "Unentschieden";
                    break;
            }
            if (sim.phase != "fight" || text != "") note.style.opacity = 0f;
            key = text + "|" + sub;
            if (key != announceKey)
            {
                bool popped = text != "" && text != announce.text;
                announceKey = key;
                // The head held up stands in the middle, so does the one at the rope: the call moves over the crater beside it, or over the winner.
                float aside = text != "FATALITY" ? 0f : nail != null ? nail.face : finishing is GallowsScene rope ? -rope.Side : 0f;
                announce.parent.style.translate = aside != 0f ? new Translate(Length.Percent(aside * 24.5f), 12f) : new Translate(0f, 0f);
                announce.text = text; announce.style.color = color;
                announceSub.text = sub; announceSub.style.display = sub == "" ? DisplayStyle.None : DisplayStyle.Flex;
                if (popped && !Fx.Reduced) StartCoroutine(Ease.Tween(0.3f, k => announce.style.scale = new Scale(Vector3.one * Mathf.LerpUnclamped(1.12f, 1f, k)), Ease.OutBack));
                else announce.style.scale = new Scale(Vector3.one);
            }
            if (Time.unscaledTime > noteUntil && note.style.opacity.value > 0f) note.style.opacity = Mathf.Max(0f, note.style.opacity.value - Time.unscaledDeltaTime * 4f);
        }

        // ---- move list ----------------------------------------------------------------------------

        void BuildMovesButton()
        {
            movesButton = new VisualElement { name = "kombat-moves-toggle" };
            movesButton.style.position = Position.Absolute; movesButton.style.top = 66;
            movesButton.style.height = 44; movesButton.style.paddingLeft = movesButton.style.paddingRight = 14;
            movesButton.style.justifyContent = Justify.Center;
            movesButton.style.backgroundColor = Palette.Stone2; Round(movesButton, 22); Border(movesButton, 2, Palette.Ink);
            movesButton.style.borderBottomWidth = 4;
            Text(movesButton, "Kombos", 13, Palette.Paper);
            AddLayer(movesButton);
            hud.Tap(movesButton, () => { Sfx.Play("click"); ShowMoves(moves == null); });
        }

        static readonly string[] MovePages = { "Kombos", "Spezial", "Ulti", "Fatality" };
        static readonly Dictionary<string, float> WordAngles = new()
        {
            ["vor"] = 0f, ["zurück"] = 180f, ["runter"] = 90f, ["hoch"] = -90f,
            ["vor-hoch"] = -45f, ["zurück-hoch"] = -135f, ["vor-runter"] = 45f, ["zurück-runter"] = 135f
        };

        /// <summary>
        /// An input of the move lists with its direction words as arrows, as they are on the screen now: "vor" points to the
        /// opponent and turns when the two change sides (the font has no diagonals, so the arrows are drawn).
        /// </summary>
        VisualElement Keys(VisualElement parent, string input, float size, Color ink)
        {
            var line = Div(parent);
            line.style.flexDirection = FlexDirection.Row; line.style.alignItems = Align.Center; line.style.flexShrink = 0;
            var words = new List<string>();
            bool after = false;
            void Flush()
            {
                if (words.Count == 0) return;
                var text = Text(line, string.Join(" ", words), size, ink);
                // "→A" is one key press; a word behind an arrow stands apart.
                text.style.whiteSpace = WhiteSpace.NoWrap; text.style.marginRight = 3; text.style.marginLeft = after && words[0] != "A" ? 4 : 0;
                words.Clear();
            }
            foreach (var word in input.Split(' '))
            {
                if (!WordAngles.TryGetValue(word, out float angle)) { words.Add(word); continue; }
                Flush();
                var arrow = Div(line);
                arrow.style.width = arrow.style.height = size * 1.2f; arrow.style.marginRight = 2;
                arrow.generateVisualContent += ctx => DrawArrow(ctx, arrow.contentRect, listFace == 1 ? angle : 180f - angle, ink, 2f, 0.44f);
                listArrows.Add(arrow); after = true;
            }
            Flush();
            return line;
        }

        string MovesHint(int page) => page == 1 && V2 ? "Mit „+“: Block halten, kostet ein Drittel der Leiste."
            : page == 2 ? "Die Ulti geht nur mit voller Leiste, ist in jede Richtung dieselbe und lässt sich blocken."
            : page == 3 ? "Die Fatality geht nur nach dem Sieg, bei FINISH IT! Rechts stehen die Grundzüge aller Fraktionen."
            : (V2 ? "A = Angriff. " : "") + $"Dein Gegner steht {(listFace == 1 ? "rechts" : "links")} von dir. Wechselt ihr die Seiten, drehen sich die Pfeile mit. Tasten im Takt drücken.";

        static void DrawCross(MeshGenerationContext ctx, Rect r, Color ink)
        {
            var p = ctx.painter2D; var c = r.center; const float a = 6.5f;
            p.strokeColor = ink; p.lineWidth = 3.5f; p.lineCap = LineCap.Round;
            p.BeginPath();
            p.MoveTo(c + new Vector2(-a, -a)); p.LineTo(c + new Vector2(a, a));
            p.MoveTo(c + new Vector2(a, -a)); p.LineTo(c + new Vector2(-a, a));
            p.Stroke();
        }

        /// <summary>The move list on four pages, so that every row stays readable on a phone held sideways.</summary>
        void ShowMoves(bool on, int page = 0)
        {
            bool was = moves != null;
            if (was) { hud.Untap(moves); moves.RemoveFromHierarchy(); moves = null; listArrows.RemoveAll(e => e.panel == null); }
            bool open = on && Own != null;
            if (Online && open != was) MatchBridge.Panel(open);
            if (!open) return;
            movesPage = page;
            string faction = Own.Faction;
            moves = new VisualElement { name = "kombat-moves" };
            moves.AddToClassList("gsg-block");
            // Over the plates for the height the rows need, clear of the corner buttons like the plates.
            moves.style.position = Position.Absolute; moves.style.left = 54; moves.style.right = 100;
            moves.style.top = 6; moves.style.bottom = 8;
            moves.style.backgroundColor = Palette.Paper; Round(moves, 16); Border(moves, 3, Palette.Ink); moves.style.borderBottomWidth = 6;
            moves.style.paddingLeft = moves.style.paddingRight = 16; moves.style.paddingTop = 8; moves.style.paddingBottom = 8;
            moves.pickingMode = PickingMode.Position;
            var head = Div(moves);
            head.style.flexDirection = FlexDirection.Row; head.style.alignItems = Align.Center; head.style.justifyContent = Justify.SpaceBetween;
            Text(head, KombatSim.FactionNames[faction], 20, Palette.Ink, true).style.whiteSpace = WhiteSpace.NoWrap;
            var pills = Div(head);
            pills.style.flexDirection = FlexDirection.Row; pills.style.flexShrink = 0;
            // Four pages and the cross beside the faction's name, also on a phone of 16:9.
            void Pill(string label, Color back, Color ink, System.Action tap, bool cross = false)
            {
                var pill = new VisualElement { name = "kombat-moves-" + label };
                pill.style.height = 44; pill.style.minWidth = 44; pill.style.marginLeft = 6; pill.style.flexShrink = 0; pill.style.justifyContent = Justify.Center;
                pill.style.backgroundColor = back; Round(pill, 22); Border(pill, 2, Palette.Ink);
                if (cross) pill.generateVisualContent += ctx => DrawCross(ctx, pill.contentRect, ink);
                else
                {
                    pill.style.paddingLeft = pill.style.paddingRight = 9;
                    var text = Text(pill, label, 13, ink); text.style.whiteSpace = WhiteSpace.NoWrap; text.style.unityTextAlign = TextAnchor.MiddleCenter;
                }
                pills.Add(pill);
                hud.Tap(pill, () => { Sfx.Play("click"); tap(); });
            }
            for (int i = 0; i < MovePages.Length; i++) { int at = i; Pill(MovePages[i], i == page ? Palette.Ink : Palette.Paper, i == page ? Palette.Paper : Palette.Ink, () => ShowMoves(true, at)); }
            Pill("Schließen", Palette.Gold, Palette.Ink, () => ShowMoves(false), true);
            movesHint = Text(moves, MovesHint(page), 11, Palette.Stone2);
            var cols = Div(moves);
            cols.style.flexDirection = FlexDirection.Row; cols.style.flexGrow = 1; cols.style.marginTop = 4;
            var a = Div(cols); a.style.flexGrow = 1; a.style.flexBasis = 0; a.style.marginRight = 12;
            var b = Div(cols); b.style.flexGrow = 1; b.style.flexBasis = 0;
            void Row(VisualElement col, string input, string name, string what)
            {
                var r = Div(col);
                r.style.marginTop = 3; r.style.flexShrink = 0;
                var line = Div(r);
                // Keys that do not fit beside the name go below it instead of over the edge.
                line.style.flexDirection = FlexDirection.Row; line.style.alignItems = Align.Center; line.style.flexWrap = Wrap.Wrap;
                var title = Text(line, $"<b>{name}</b>", 13, Palette.Ink);
                title.enableRichText = true; title.style.whiteSpace = WhiteSpace.NoWrap; title.style.marginRight = 8;
                Keys(line, input, 13, Palette.Ink);
                Text(r, what, 11, Palette.Stone2);
            }
            void Rows((string input, string name, string note)[] list)
            {
                for (int i = 0; i < list.Length; i++) Row(i < (list.Length + 1) / 2 ? a : b, list[i].input, list[i].name, list[i].note);
            }
            if (page == 0) Rows(Strings[faction].Select(e => (e.input, e.name, e.note)).ToArray());
            else if (page == 1) Rows(KombatSim.Specials[faction].Select(e => (e.input, e.name, V2 && KombatSim.BoostNotes.TryGetValue(e.name, out var more) ? $"{e.note}\n<b>+</b> {more}" : e.note)).ToArray());
            else if (page == 2)
            {
                foreach (var move in KombatSim.Ultis[faction]) Row(a, move.input, move.name, move.note);
                foreach (var use in KombatSim.MeterUses.Skip(1)) Row(b, use.input, use.name, use.note);
                Row(b, "Block tippen", "Ausbrechen", "in einer gegnerischen Kombo, kostet die halbe Leiste");
            }
            else
            {
                foreach (var fat in KombatSim.Fatalities[faction]) Row(a, string.Join(" ", fat.seq.Select(d => DirNames[d])) + " + " + FinishButton(fat.button), fat.name,
                    fat.range == "nah" ? "nah dran" : $"mit mindestens {(fat.min > 2 ? "drei" : "zwei")} Metern Abstand");
                if (V2) foreach (var step in KombatSim.Steps) Row(b, step.input, step.name, step.note);
                Row(b, "Block halten", "Block", "tief nur geduckt, Überkopf nur stehend");
                Row(b, "Wurf", "Wurf", "packt aus der Nähe, auch durch den Block");
                Row(b, "Wurf", "Wurf lösen", "sofort tippen, wenn du gepackt wirst");
            }
            // On a smaller phone the rows shrink instead of running out of the panel.
            cols.style.transformOrigin = new TransformOrigin(0f, 0f);
            cols.RegisterCallback<GeometryChangedEvent>(_ =>
            {
                float need = Mathf.Max(a.childCount > 0 ? a[a.childCount - 1].layout.yMax : 0f, b.childCount > 0 ? b[b.childCount - 1].layout.yMax : 0f), room = cols.layout.height;
                if (need > 0f && room > 0f) cols.style.scale = new Scale(Vector3.one * Mathf.Min(1f, room / need));
            });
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
            pickTitle = Text(pick, "Wähle deine Fraktion", 26, Palette.Paper, true);
            pickTitle.style.marginBottom = 8;
            var row = Div(pick);
            row.style.flexDirection = FlexDirection.Row; row.style.justifyContent = Justify.Center;
            for (int i = 0; i < pickCards.Length; i++)
            {
                string faction = KombatSim.Factions[i];
                var look = LookOf(faction);
                var card = new VisualElement { name = "kombat-card-" + faction };
                card.style.width = 270; card.style.marginLeft = card.style.marginRight = 8;
                card.style.paddingLeft = card.style.paddingRight = 12; card.style.paddingTop = 8; card.style.paddingBottom = 10;
                card.style.backgroundColor = look.card;
                Round(card, 16); Border(card, 3, look.border); card.style.borderBottomWidth = 6;
                card.style.alignItems = Align.Center;
                var ink = look.ink;
                var emblem = Div(card);
                emblem.style.width = 40; emblem.style.height = 40;
                emblem.generateVisualContent += ctx => DrawEmblem(ctx, faction, emblem.contentRect, look.mark);
                var name = Text(card, KombatSim.FactionNames[faction], 22, ink, true);
                name.style.unityTextAlign = TextAnchor.MiddleCenter;
                var text = Text(card, look.text, 12, ink);
                text.style.unityTextAlign = TextAnchor.MiddleCenter; text.style.marginTop = 2;
                var list = Div(card);
                list.style.marginTop = 6; list.style.alignSelf = Align.Stretch;
                foreach (var e in Strings[faction].Take(2).Concat(KombatSim.Specials[faction].Take(2)))
                {
                    var l = Div(list);
                    l.style.flexDirection = FlexDirection.Row; l.style.alignItems = Align.Center;
                    var move = Text(l, $"<b>{e.name}</b>", 11, ink);
                    move.enableRichText = true; move.style.whiteSpace = WhiteSpace.NoWrap; move.style.marginRight = 6;
                    Keys(l, e.input, 11, ink);
                }
                var ulti = Text(card, $"Ulti „{KombatSim.Ultis[faction][0].name}“", 11, look.soft);
                ulti.style.marginTop = 6; ulti.style.unityTextAlign = TextAnchor.MiddleCenter;
                var fat = Text(card, "Fatality " + string.Join(" oder ", KombatSim.Fatalities[faction].Select(f => $"„{f.name}“")), 11, look.soft);
                fat.style.marginTop = 1; fat.style.unityTextAlign = TextAnchor.MiddleCenter;
                pickTags[i] = Text(card, "Gewählt", 13, ink, true);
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
                var look = LookOf(b.Faction);
                var half = Div(vs);
                half.style.flexGrow = 1; half.style.flexBasis = 0;
                half.style.backgroundColor = look.card;
                half.style.alignItems = Align.Center; half.style.justifyContent = Justify.Center;
                Border(half, 0, Palette.Ink);
                if (i == 0) { half.style.borderRightWidth = 4; half.style.borderRightColor = Palette.Ink; }
                var emblem = Div(half);
                emblem.style.width = 64; emblem.style.height = 64;
                string faction = b.Faction;
                emblem.generateVisualContent += ctx => DrawEmblem(ctx, faction, emblem.contentRect, look.mark);
                Text(half, KombatSim.FactionNames[b.Faction], 30, look.ink, true);
                Text(half, OnTV ? console.Flow.Label(i) + " · " + seats[i].name :
                    i < seats.Count ? (seats[i].isPlayer ? "Du" : seats[i].name) : "", OnTV ? 21 : 15, look.ink);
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
            finishHint.style.position = Position.Absolute; finishHint.style.left = finishHint.style.right = 8; finishHint.style.top = OnTV ? 89 : 63;
            finishHint.style.alignItems = Align.Center;
            var card = Div(finishHint);
            card.style.backgroundColor = Palette.Glass; Round(card, 14); Border(card, 2, Palette.Gold);
            card.style.paddingLeft = card.style.paddingRight = 14; card.style.paddingTop = 5; card.style.paddingBottom = 5;
            // One row (input, then the distance check), so the card stays above both fighters' heads;
            // narrow screens wrap the distance check under the input.
            card.style.flexDirection = FlexDirection.Row; card.style.alignItems = Align.Center;
            card.style.flexWrap = Wrap.Wrap; card.style.justifyContent = Justify.Center; card.style.maxWidth = Length.Percent(100);
            // The winner gets a single card with the inputs, never a second call over it.
            finishCall = Text(card, "FINISH IT!", 14, Ember, true);
            finishCall.style.marginRight = 10;
            finishArrows = Div(card);
            finishRange = Text(card, "", 12, Palette.Paper);
            finishRange.style.marginLeft = 12;
            finishHint.style.display = DisplayStyle.None;
            AddLayer(finishHint);
        }

        /// <summary>One line per fatality: its input as arrows as the own fighter faces now; filled ones are entered.</summary>
        void FillFinishHint(Kombatant b)
        {
            finishArrows.Clear();
            finishCall.text = OnTV ? console.Flow.Label(b.slot) + " · FINISH IT!" : "FINISH IT!";
            var defs = KombatSim.Fatalities[b.Faction];
            // Two inputs stay as low as possible: the card must not cover the heads.
            float size = defs.Length > 1 ? 28f : 34f;
            foreach (var def in defs)
            {
                var line = Div(finishArrows);
                line.style.flexDirection = FlexDirection.Row; line.style.alignItems = Align.Center;
                if (defs.Length > 1) line.style.height = size + 4f;
                var name = Text(line, def.name, 14, Palette.Gold, true);
                name.style.marginRight = 8;
                if (defs.Length > 1) name.style.width = 128;
                for (int i = 0; i < def.seq.Length; i++)
                {
                    int d = def.seq[i];
                    var key = Div(line);
                    key.name = "pfeil";
                    key.style.width = key.style.height = size; key.style.marginLeft = key.style.marginRight = 3;
                    Round(key, 8); Border(key, 2, Palette.Gold);
                    // Screen direction: forward is towards the opponent.
                    float angle = d == 3 ? 90f : d == 4 ? -90f : (d == 1) == (b.face == 1) ? 0f : 180f;
                    key.generateVisualContent += ctx => DrawArrow(ctx, key.contentRect, angle, key.userData is bool done && done ? Palette.Ink : Palette.Gold);
                }
                var label = OnTV ? ConsoleEdition.KeyMap.Label(console.Flow, b.slot, def.button == "a" ? ConsoleEdition.Key.Square : ConsoleEdition.Key.Triangle) : FinishButton(def.button);
                if (OnTV) ConsoleEdition.ButtonSigns.Line(line, "+ " + label, 17, Palette.Paper).style.marginLeft = 8;
                else Text(line, "+ " + label, 15, Palette.Paper, true).style.marginLeft = 8;
            }
            finishFaction = b.Faction;
            lastFace = b.face;
        }

        static void DrawArrow(MeshGenerationContext ctx, Rect r, float angle, Color color, float width = 3.5f, float reach = 0.32f)
        {
            var p = ctx.painter2D;
            var c = new Vector2(r.width / 2f, r.height / 2f);
            var d = new Vector2(Mathf.Cos(angle * Mathf.Deg2Rad), Mathf.Sin(angle * Mathf.Deg2Rad));
            var n = new Vector2(-d.y, d.x);
            float len = Mathf.Min(r.width, r.height) * reach;
            p.strokeColor = color; p.lineWidth = width; p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
            p.BeginPath(); p.MoveTo(c - d * len); p.LineTo(c + d * len); p.Stroke();
            p.BeginPath(); p.MoveTo(c + d * len - d * len * 0.6f + n * len * 0.55f); p.LineTo(c + d * len); p.LineTo(c + d * len - d * len * 0.6f - n * len * 0.55f); p.Stroke();
        }

        void UpdateFinishHint()
        {
            var own = OnTV ? sim.ById(sim.winner) : Own;
            bool on = own != null && sim.phase == "finish" && sim.winner == own.id && sim.phaseAt >= 0;
            finishHint.style.display = on ? DisplayStyle.Flex : DisplayStyle.None;
            if (!on) return;
            if (finishFaction != own.Faction || lastFace != own.face || finishArrows.childCount == 0) FillFinishHint(own);
            var defs = KombatSim.Fatalities[own.Faction];
            var opp = sim.OpponentOf(own.id);
            // How much of each sequence is entered (the newest directions match its start).
            var recent = own.hist.Where(h => sim.time - h.at <= KombatSim.HistoryMs).Select(h => h.d).ToList();
            for (int row = 0; row < defs.Length; row++)
            {
                var seq = defs[row].seq;
                int done = Mathf.Min(seq.Length, recent.Count), index = 0;
                while (done > 0 && !recent.Skip(recent.Count - done).SequenceEqual(seq.Take(done))) done--;
                foreach (var key in finishArrows[row].Children().Where(e => e.name == "pfeil"))
                {
                    bool filled = index++ < done;
                    if (key.userData is bool was && was == filled) continue;
                    key.userData = filled;
                    key.style.backgroundColor = filled ? Palette.Gold : Palette.WithAlpha(Plum, 0.6f);
                    key.MarkDirtyRepaint();
                }
            }
            double dist = opp != null ? System.Math.Abs(opp.x - own.x) : 0;
            bool inRange = defs.Any(def => dist >= def.min && dist <= def.max);
            finishRange.text = inRange ? "Abstand passt" : defs[0].range == "nah" ? "Näher heran" : "Mehr Abstand";
            finishRange.style.color = inRange ? Palette.TileSafe : Palette.Paper;
        }

        // ---- per frame ----------------------------------------------------------------------------

        void UpdateHud(float dt)
        {
            UpdatePlates(dt);
            UpdateAnnouncer();
            UpdateFinishHint();
            bool showVs = sim.phase == "vs";
            if (showVs && vsShown < 0f) { FillVs(); vsShown = Time.unscaledTime; }
            if (!showVs) vsShown = -1f;
            vs.style.display = showVs && (OnTV || !hud.HasOverlay) ? DisplayStyle.Flex : DisplayStyle.None;
            if (OnTV)
            {
                top.style.display = showVs || sim.phase == "select" ? DisplayStyle.None : DisplayStyle.Flex;
                return;
            }
            var own = Own;
            // Faction pick: the cards while the pick runs; the own choice is marked, the other one dims.
            bool picking = sim.phase == "select" && me >= 0 && (phase == Phase.Play || Online);
            pick.style.display = picking && !hud.HasOverlay ? DisplayStyle.Flex : DisplayStyle.None;
            if (picking)
            {
                // A figure with fixed skills shows its faction only; the others choose between the free ones.
                string mine = own.faction, tied = FixedFaction(seats[me].figureId);
                pickTitle.text = tied != "" ? "Deine Fraktion" : "Wähle deine Fraktion";
                for (int i = 0; i < pickCards.Length; i++)
                {
                    string faction = KombatSim.Factions[i];
                    pickCards[i].style.display = (tied != "" ? tied == faction : KombatSim.FreeFactions.Contains(faction)) ? DisplayStyle.Flex : DisplayStyle.None;
                    pickTags[i].text = tied != "" ? "Gehört fest zu deiner Figur" : "Gewählt";
                    pickTags[i].style.display = mine == faction ? DisplayStyle.Flex : DisplayStyle.None;
                    pickCards[i].style.opacity = mine != "" && mine != faction ? 0.4f : 1f;
                }
                var other = sim.OpponentOf(own.id);
                int left = Mathf.Max(0, Mathf.CeilToInt((float)((KombatSim.SelectMs - (sim.time - sim.phaseAt)) / 1000.0)));
                pickStatus.text = (other != null && other.faction != "" ? $"Gegenüber: {KombatSim.FactionNames[other.faction]}" : "Dein Gegenüber wählt noch …") + $" · noch {left} s, danach entscheidet der Zufall";
            }
            // The pick cards and the VS board take the whole frame; the plates come back with the first round.
            top.style.display = (picking || showVs) && !hud.HasOverlay ? DisplayStyle.None : DisplayStyle.Flex;

            // Controls: shown from the first round, usable while the own fighter takes input.
            if (phase == Phase.Play || Online) hud.SetControlsVisible(ControlsVisible && phase == Phase.Play);
            bool controlled = Controlled;
            foreach (var id in new[] { "a", "b", "bl", "sp", "th" }) hud.SetActionEnabled(id, controlled);
            if (own != null)
            {
                var opponent = sim.players[1 - me];
                bool held = own.stun == "held";
                bool close = held || (V2 && controlled && own.ground && opponent.ground && System.Math.Abs(own.x - opponent.x) <= KombatSim.ThrowRange);
                var grab = hud.Root.Q("btn-th");
                if (grab != null)
                {
                    grab.EnableInClassList("gsg-action--gold", close); grab.EnableInClassList("gsg-action--stone", !close);
                    // In a grip the throw button frees: it says so.
                    var label = grab.Q<Label>(className: "gsg-action__label");
                    if (label != null && label.text != (held ? "Lösen" : "Wurf")) label.text = held ? "Lösen" : "Wurf";
                }
                float charge = Mathf.Clamp01((float)(own.meter / KombatSim.MeterMax));
                bool ready = KombatSim.SuperReady(own);
                // The held block turns Spezial into its boosted version, if the meter pays for it.
                bool boosting = V2 && controlled && hud.Held("bl") && own.meter >= KombatSim.BoostCost;
                var special = hud.Root.Q("btn-sp");
                if (special != null) { special.EnableInClassList("gsg-action--gold", boosting); special.EnableInClassList("gsg-action--cyan", !boosting); }
                hud.SetActionEnabled("su", controlled && ready);
                var super = hud.Root.Q("btn-su");
                if (super != null) { super.EnableInClassList("gsg-action--gold", ready); super.EnableInClassList("gsg-action--stone", !ready); }
                if (Mathf.Abs(charge - superCharge) > 0.004f) { superCharge = charge; superRing?.MarkDirtyRepaint(); }
            }
            int side = own != null && own.face != 0 ? own.face : 1;
            if (side != listFace)
            {
                listFace = side;
                foreach (var arrow in listArrows) arrow.MarkDirtyRepaint();
                if (moves != null) movesHint.text = MovesHint(movesPage);
            }
            // In the finish the hint shows the Fatality input; the list stays closed.
            Hud.SetEdge(movesButton, FightControls.MovementRight, 10);
            movesButton.style.display = ControlsVisible && phase == Phase.Play && own != null && own.faction != "" && sim.phase != "finish" && !hud.HasOverlay ? DisplayStyle.Flex : DisplayStyle.None;
            if (moves != null && (own == null || movesFaction != own.Faction || hud.HasOverlay || sim.phase == "finish" || sim.phase == "fatality" || sim.phase == "end")) ShowMoves(false);
        }
    }
}

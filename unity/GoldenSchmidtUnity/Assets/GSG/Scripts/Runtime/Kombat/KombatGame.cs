using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using GSG.ConsoleEdition;

namespace GSG.Kombat
{
    /// <summary>
    /// Golden Kombat in Unity, held sideways: one against one in the gold forge, two factions with
    /// their own strings, specials, super and fatality. The rules are <see cref="KombatSim"/> (a port
    /// of shared/matches/goldenKombat.ts). Alone it runs the fight against a bot; in a room
    /// (<c>?spiel=online</c>) the room computes and this scene draws its snapshots, the own fighter
    /// predicted ahead (KombatGame.Online.cs). Forge and fatality props in KombatGame.Arena.cs,
    /// fighters, shots and camera in KombatGame.Views.cs, health bars, faction pick, move list and
    /// announcer in KombatGame.Hud.cs.
    /// </summary>
    public partial class KombatGame : MatchGame, IOnlineMatch, IOnlineHitView
    {
        const float StepTime = KombatSim.StepMs / 1000f;

        KombatSim sim;
        float acc;
        int me;
        bool built;
        string[] ids;
        HitView hitView;
        bool training, trainingPaused;

        /// <summary>Fight training: the app's hit view in front of the figures (empty = off).</summary>
        public void OnHitView(OnlineHitView view)
        {
            trainingPaused = view.paused;
            (hitView ??= new HitView()).Show(view);
        }

        protected override string GameName => "Golden Kombat";
        protected override string Kicker => "Unity-Test · Du gegen einen Bot";
        protected override int PlayerCount => 2;
        protected override string Intro => "Eins gegen eins in der Goldschmiede. Goldene Garde, Schattenklan oder Flammenteufel: Viele Figuren gehören fest zu einer Fraktion, die übrigen wählen Garde oder Schattenklan. Gewinne zwei Runden und beende den Kampf mit der Fatality. Der Stick steuert die Richtung. Unter Kombos findest du die Angriffe deiner Fraktion.";
        protected override string ResultText => "Zwei gewonnene Runden entscheiden. Nach fünf Runden zählen Runden, dann Gesundheit, dann Schaden.";
        /// <summary>Stick and buttons show from the first round on (the faction pick has its own cards).</summary>
        protected override bool ControlsVisible => sim != null && me >= 0 && (!Online || built) && sim.phase != "select" && sim.phase != "vs" && sim.phase != "fatality" && sim.phase != "end" && !sim.gone[me];
        Kombatant Own => me >= 0 && sim != null ? sim.players[me] : null;
        /// <summary>Whether the own fighter takes input now (as the rules' <c>controlled</c>).</summary>
        bool Controlled => Own != null && (sim.phase == "fight" || (sim.phase == "finish" && sim.winner == Own.id && sim.phaseAt >= 0));

        ConsoleStart console;
        bool OnTV => console != null;

        protected override void Start()
        {
            console = ConsoleStart.Current;
            if (!OnTV) { base.Start(); return; }
            var flow = console.Flow;
            try
            {
                ConsoleFlow.Validate(flow.FigureId(0), flow.FigureId(1), id => ConsoleAssets.Require(id));
                seats = new List<Seat>();
                for (int i = 0; i < 2; i++)
                    seats.Add(new Seat { slot = i, index = i, isPlayer = flow.Human(i), figureId = flow.FigureId(i), name = flow.Name(i) });
                Sfx.Ensure();
                Fx.Ensure();
                Setup();
                flow.Attach(sim);
                phase = Phase.Play;
                Sfx.Instance.StartLoops();
            }
            catch (System.Exception ex)
            {
                Debug.LogException(ex);
                flow.Fail(ex.Message);
                enabled = false;
            }
        }

        protected override void OnApplicationFocus(bool focused)
        {
            if (!OnTV) base.OnApplicationFocus(focused);
        }

        protected override void Setup()
        {
            me = OnTV ? -1 : seats.FindIndex(s => s.isPlayer);
            ids = seats.Select(s => Online ? MatchBridge.Setup.players[s.index].id : "p" + s.index).ToArray();
            if (!OnTV) hud.Root.AddToClassList("gsg-root--wide");
            BuildArena();
            BuildCamera();
            NewSim();
            BuildViews();
            V2 = OnTV || (Online ? MatchBridge.Setup.duelV2 : AppLink.Param("layout") != "legacy");
            BuildHud();
            if (Online) { hud.SetControlsVisible(false); MatchBridge.Register(this); }
        }

        protected override void OnBegin()
        {
            // The round clock sits in the medallion between the health bars.
            if (timerFill != null) timerFill.parent.style.display = UnityEngine.UIElements.DisplayStyle.None;
            if (!Online) { NewSim(); ResetViews(); }
        }

        void NewSim()
        {
            // Figures with fixed skills bring their faction along.
            sim = new KombatSim(ids, (uint)System.Environment.TickCount, seats.Select(s => s.figureId).ToArray());
            acc = 0f;
        }

        // ---- loop ------------------------------------------------------------------------------

        void Update()
        {
            if (sim == null || (OnTV && console.Flow.Screen != Page.Duel)) return;
            float dt = Time.deltaTime;
            if (Online)
            {
                if (!built) return;
                if (Playing && ControlsVisible) OnlineControls();
                StepPrediction(dt);
            }
            else if (phase == Phase.Play)
            {
                if (!OnTV) LocalControls();
                acc += dt;
                int guard = 0;
                while (acc >= StepTime && !sim.done && guard++ < 6)
                {
                    acc -= StepTime;
                    if (OnTV) console.Flow.StepBot();
                    else for (int i = 0; i < sim.players.Count; i++) if (i != me) sim.ApplyBot(i, sim.Bot(i));
                    Advance();
                    foreach (var e in sim.events) OnEvent(e.kind, e.text, e.ids.Select(Seat).ToArray(), e.hit);
                    sim.events.Clear();
                }
                if (sim.done)
                {
                    if (OnTV) { phase = Phase.Ended; console.Flow.Result(); }
                    else Finish();
                }
            }
            Draw(trainingPaused ? 0f : dt, Mathf.Clamp01(acc / StepTime));
            UpdateHud(dt);
        }

        int Seat(string id) => System.Array.IndexOf(ids, id);

        /// <summary>The stick in field directions (y down, as the rules read it) and the held block.</summary>
        bool V2;
        KombatInput StickInput() => new KombatInput { x = hud.Stick.x, y = -hud.Stick.y, ha = hud.Held("bl"), hb = V2 };

        /// <summary>Two quick taps to one side are a step (web: KombatControls), timed by the touches themselves and not by the
        /// frames, so they count on a slow phone as well; an action button in between keeps them apart.</summary>
        bool Stepped(KombatInput input)
        {
            bool twice = false;
            foreach (var (stick, at) in hud.StickChanges) twice |= steps.Track(stick.x, -stick.y, at * 1000.0) != 0;
            // Nothing new after the changes above, unless the controls were reset outside a touch.
            steps.Track(input.x, input.y, Time.realtimeSinceStartupAsDouble * 1000.0);
            foreach (var key in ActionKeys) if (hud.Pressed(key)) steps.Clear();
            return twice && V2 && sim.phase == "fight";
        }
        readonly CombatKit.SideTap steps = new();
        static readonly string[] ActionKeys = { "a", "b", "bl", "sp", "su", "th" };

        void LocalControls()
        {
            if (me < 0) return;
            sim.inputs[me] = StickInput();
            if (Stepped(sim.inputs[me])) sim.Press(me, "n", KombatSim.CmdDash);
            if (hud.Pressed("a")) sim.Press(me, "a");
            if (hud.Pressed("b")) sim.Press(me, V2 ? "n" : "b", V2 ? KombatSim.CmdJump : 0);
            if (hud.Pressed("bl")) sim.Press(me, "n", KombatSim.CmdBlock);
            if (hud.Pressed("sp")) sim.Press(me, "n", V2 ? KombatSim.CmdSpecialV2 : KombatSim.CmdSpecial);
            if (hud.Pressed("su")) sim.Press(me, "n", KombatSim.CmdSuper);
            if (hud.Pressed("th")) sim.Press(me, "n", KombatSim.CmdThrow);
        }

        /// <summary>A faction card was tapped during the pick.</summary>
        void PickFaction(string faction)
        {
            if (me < 0 || sim.phase != "select" || Own.faction != "" || phase != Phase.Play) return;
            int command = KombatSim.CommandOf(faction);
            Sfx.Play("click");
            if (Online) Send("n", command, StickInput());
            else sim.Press(me, "n", command);
        }

        /// <summary>One rules step; the views keep where everyone was for smooth drawing in between.</summary>
        void Advance()
        {
            Remember();
            sim.Advance();
        }

        // ---- events: sounds, effects, short notes ----------------------------------------------

        void Contact(int target, KombatImpact hit, string fallback)
        {
            if (target < 0 || target >= views.Count) return;
            var cls = hit?.cls ?? fallback;
            if (!GSG.Fight.FightSim.HitFeel.TryGetValue(cls, out var feel)) return;
            var point = hit == null ? HitPoint(target) : W(hit.x, hit.y) + Vector3.back * .35f;
            var color = cls switch {
                "light" => Palette.Paper, "medium" => Palette.Gold, "heavy" => Palette.Door,
                "parry" => Palette.TileSafe, _ => Palette.Seesaw
            };
            Fx.Sparks(point, color, feel.sparks);
            switch (cls)
            {
                case "light": Sfx.Play("slap", .75f, 1.05f); break;
                case "medium": Sfx.Play("punch", .95f); break;
                case "heavy": Sfx.Play("smash"); break;
                case "block": Sfx.Play("guard", .9f); break;
                case "parry": Sfx.Play("parry"); break;
                case "break": Sfx.Play("shatter", .9f); break;
            }
            // Blows with fire or with a blade are heard as such.
            int from = hit == null ? -1 : Seat(hit.by);
            if (from >= 0 && cls is "medium" or "heavy" && sim.players[from].Faction != "garde") Sfx.Play(sim.players[from].Faction == "flammen" ? "fire" : "blade", .4f, 1.15f);
            if (feel.shake > 0 && !Fx.Reduced) Shake((float)feel.shake);
            // The timeline of an ulti owns both bodies from its first blow on.
            if (trainingPaused || hit == null || sim.phase is "end" or "fatality" || KombatSim.IsUlti(hit.move)) return;
            int by = Seat(hit.by);
            float until = Time.unscaledTime + (float)feel.stop / 1000f;
            if (cls == "break")
            {
                // In a breaker the event names the escaping fighter, not the opponent.
                HoldContact(1 - target, until, "medium", null);
            }
            else HoldContact(target, until, cls, null);
            // A projectile may arrive after its owner has started a different move.
            if (by >= 0 && Motions.ContainsKey(hit.move)) HoldContact(by, until, cls, hit.move);
        }

        /// <summary>One event of the rules (local) or of the room (online); seats as indices (−1 unknown).</summary>
        void OnEvent(string kind, string text, int[] who, KombatImpact hit)
        {
            int a = who.Length > 0 ? who[0] : -1;
            bool mine = a >= 0 && (OnTV || a == me);
            switch (kind)
            {
                case "hit": case "bighit": case "block": case "parry":
                    if (a < 0) break;
                    Contact(a, hit, kind == "bighit" ? "heavy" : kind == "hit" ? "medium" : kind);
                    if (kind is "hit" or "bighit" && hit != null && Bursts(hit.move) && Seat(hit.by) is >= 0 and var by) Burst(by, W(hit.x, hit.y) + Vector3.back * .3f, sim.time);
                    if (kind == "parry") Callout("Konter!", "", Palette.Gold, 0.7f, small: true);
                    break;
                case "clash":
                    Fx.Sparks((Center(0) + Center(1)) / 2f, Palette.Hold, 14);
                    Sfx.Play("parry", 0.9f, 0.9f);
                    break;
                case "shot": Sfx.Play("swing", mine ? 0.8f : 0.5f, 0.9f); break;
                case "throw":
                    if (a < 0) break;
                    Fx.Dust(Feet(a), Palette.StoneShadow, 18);
                    Contact(a, hit, "heavy");
                    Sfx.Play("heave", 0.6f, 0.9f);
                    break;
                case "down":
                    if (a < 0) break;
                    Fx.Dust(Feet(a), Palette.StoneShadow, 12);
                    Sfx.Play("thud", 0.9f, 0.95f);
                    break;
                case "teleport":
                    if (a < 0) break;
                    Sfx.Play("vanish", mine ? 1f : 0.7f);
                    break;
                case "super":
                    if (a < 0) break;
                    Fx.Glow(Center(a), FactionGlow(a), 24);
                    Power(a, 0.9f);
                    break;
                case "comeback":
                    // Low on energy: from here the meter fills faster, which the colour of its bar shows.
                    if (a < 0) break;
                    Fx.Glow(Center(a), Ember, 20);
                    Sfx.Play("burst", mine ? 0.5f : 0.35f, 1.3f);
                    Power(a, 0.6f);
                    Callout(text + "!", "", Ember, 0.9f, small: true);
                    break;
                case "dodge":
                    if (a < 0) break;
                    Sfx.Play("dive", mine ? 1f : 0.6f, 1.15f);
                    plates[a].pushed = Time.unscaledTime;
                    break;
                case "ultistop":
                    // Blocked: the attacker bounces off, the scene never starts.
                    if (a < 0) break;
                    Fx.Sparks(Center(a), Palette.Paper, 26);
                    Sfx.Play("guard", 1f, 0.75f);
                    Sfx.Play("parry", 1f, 0.8f);
                    Callout(text + "!", "", Palette.Paper, 1f, small: true);
                    break;
                case "ulti":
                    // The first blow landed: from here the scene runs to its end.
                    if (a < 0) break;
                    Sfx.Play("smash", 1f, 0.85f);
                    Sfx.Play("rumble", 0.9f, 0.7f);
                    Power(a, 0.8f, 0.8f);
                    if (text != "") Callout(text, "", LookOf(sim.players[a].Faction).glow, 1.5f);
                    break;
                case "boost":
                    if (a < 0) break;
                    Stage("boost", a, sim.time);
                    Power(a, mine ? 0.9f : 0.6f);
                    break;
                case "breaker":
                    if (a < 0) break;
                    Contact(a, hit, "break");
                    Callout("Ausgebrochen!", "", Palette.Paper, 0.7f, small: true);
                    break;
                case "grab":
                    if (a < 0) break;
                    Sfx.Play("grab");
                    break;
                case "escape":
                    if (a < 0) break;
                    Contact(a, hit, "break");
                    Callout(text, "", Palette.Paper, 0.7f, small: true);
                    break;
                case "combo":
                    if (!string.IsNullOrEmpty(text) && a >= 0) Callout(text, "", mine ? Palette.Gold : Palette.Paper, 0.8f, small: true);
                    if (mine) Sfx.Play("chime", 0.6f, 1.5f);
                    break;
                case "pick": Sfx.Play("tick", 0.7f, mine ? 1.2f : 0.9f); break;
                case "vs": Sfx.Play("heave", 0.8f, 0.7f); Sfx.Play("rumble", 0.5f); break;
                case "round": Sfx.Play("count", 0.9f); break;
                case "fight": Sfx.Play("gong", 0.9f); break;
                case "ko":
                case "time":
                    Sfx.Play(kind == "ko" ? "ko" : "gong");
                    Shake(0.6f);
                    break;
                case "finish": Sfx.Play("gong", 0.9f, 0.7f); break;
                case "finished":
                    if (who.Length > 1) Contact(who[1], hit, "heavy");
                    break;
                case "fatality":
                    Sfx.Play("ko", 1f, 0.75f);
                    Power(a, 0.8f, 0.7f);
                    break;
                case "win":
                    Sfx.Play(a == me || me < 0 ? "fanfare" : "lose", 0.8f);
                    if (a >= 0 && (OnTV || !(sim.finisher == "fatality" && a != me))) Fx.Confetti(Center(a) + Vector3.up, 40);
                    break;
            }
        }

        /// <summary>A fighter gathers strength: gold rings, shadow seethes, fire flares.</summary>
        void Power(int seat, float volume, float pitch = 1f)
        {
            if (seat >= 0) Sfx.Play(sim.players[seat].Faction switch { "garde" => "gold", "flammen" => "fire", _ => "ink" }, volume, pitch);
        }

        Color FactionGlow(int seat) => LookOf(sim.players[seat].Faction).glow;

        // ---- result ----------------------------------------------------------------------------

        protected override List<(Seat seat, string value)> Ranking() =>
            sim.Standings().Select(b => (seats[b.slot], RankText(b))).ToList();

        string RankText(Kombatant b)
        {
            // Short, as the result table shows two columns: "2 Runden · Garde · Fatality".
            string faction = b.faction == "" ? "" : " · " + LookOf(b.faction).brief;
            string rounds = b.rounds == 1 ? "1 Runde" : $"{b.rounds} Runden";
            return sim.gone[b.slot] ? "aufgegeben" : rounds + faction + (b.id == sim.winner && sim.finisher == "fatality" ? " · Fatality" : "");
        }

        protected override bool SamePlace(Seat a, Seat b)
        {
            if (sim.winner != null) return false;
            var x = sim.players[a.index]; var y = sim.players[b.index];
            return x.rounds == y.rounds && x.hp == y.hp && x.dealt == y.dealt && sim.gone[a.index] == sim.gone[b.index];
        }
    }
}

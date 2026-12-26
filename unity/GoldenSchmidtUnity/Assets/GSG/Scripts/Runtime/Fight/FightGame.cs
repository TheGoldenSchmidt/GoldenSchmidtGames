using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Fight
{
    /// <summary>
    /// Super Schulterkampf in Unity, held sideways: a platform fighter on a floating island over the
    /// sea. The rules are <see cref="FightSim"/> (a port of shared/matches/schulterkampf.ts). Alone it
    /// runs the match against three bots; in a room (<c>?spiel=online</c>) the room computes and this
    /// scene draws its snapshots, the own fighter predicted ahead (FightGame.Online.cs). Arena and
    /// items in FightGame.Arena.cs, fighters, shots, camera and damage cards in FightGame.Views.cs.
    /// </summary>
    public partial class FightGame : MatchGame, IOnlineMatch, IOnlineHitView
    {
        const float StepTime = FightSim.StepMs / 1000f;
        /// <summary>Test area: three lives, four minutes.</summary>
        const int LocalLives = 3;
        const double LocalMinutes = 4;

        FightSim sim;
        FightCombo combo;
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

        protected override string GameName => "Super Schulterkampf";
        protected override string Intro => "Deine Figur bestimmt deine Angriffe. Angriff schlägt mehrmals hintereinander, seitlich mit einem Schritt; oben, schräg oben und unten geben eigene Treffer. Nach zwei Schlägen beendet auch seitlich die Folge. Spezial wirkt getippt, ab 0,4 s und voll geladen verschieden, mit einer Richtung beim Loslassen seitlich, nach oben oder nach unten.";
        protected override string ResultText => "Wer alle Leben verliert, scheidet aus. Nach der Zeit zählen Leben, dann weniger Schaden.";
        protected override bool ControlsVisible => sim != null && me >= 0 && sim.players[me].outAt < 0 && (!Online || built);
        Brawler Own => me >= 0 && sim != null ? sim.players[me] : null;

        protected override void Setup()
        {
            me = seats.FindIndex(s => s.isPlayer);
            ids = seats.Select(s => Online ? MatchBridge.Setup.players[s.index].id : "p" + s.index).ToArray();
            hud.Root.AddToClassList("gsg-root--wide");
            BuildArena();
            BuildCamera();
            NewSim(LocalLives, LocalMinutes);
            BuildViews();
            BuildHud();
            if (Online) { hud.SetControlsVisible(false); MatchBridge.Register(this); }
        }

        protected override void OnBegin() { if (!Online) { NewSim(LocalLives, LocalMinutes); ResetViews(); } }

        void NewSim(int lives, double minutes)
        {
            sim = new FightSim(ids, lives, minutes, (uint)System.Environment.TickCount, seats.Select(s => Kombat.KombatGame.FixedFaction(s.figureId)).ToList());
            combo = new FightCombo(ids.Length, me < 0 ? null : ids[me]);
            acc = 0f;
        }

        void BuildHud()
        {
            hud.AddChip("time", "4:00");
            // Compact fight controls as in the web view: Angriff in the corner, Sprung, Spezial (held to charge)
            // and Block around it, Aufheben/Werfen on the right edge; joystick or direction keys on the left.
            hud.UseFightControls();
            hud.AddFightAction("a", Hud.Icon.Shove, "Angriff", Hud.Tone.Gold, Hud.FightSlot.Main);
            hud.AddFightAction("j", Hud.Icon.Jump, "Sprung", Hud.Tone.Cyan, Hud.FightSlot.Left);
            hud.AddFightAction("b", Hud.Icon.Dive, "Spezial", Hud.Tone.Pink, Hud.FightSlot.Diag);
            hud.AddFightAction("d", Hud.Icon.Shield, "Block", Hud.Tone.Stone, Hud.FightSlot.Up);
            hud.AddFightAction("t", Hud.Icon.Grab, "Aufheben", Hud.Tone.Stone, Hud.FightSlot.EdgeUp);
            BuildCards();
            BuildReadout();
        }

        // ---- loop ------------------------------------------------------------------------------

        void Update()
        {
            if (sim == null) return;
            float dt = Time.deltaTime;
            if (Online)
            {
                if (!built) return;
                if (Playing && ControlsVisible) OnlineControls();
                StepPrediction(dt);
            }
            else if (phase == Phase.Play)
            {
                LocalControls();
                acc += dt;
                int guard = 0;
                while (acc >= StepTime && !sim.done && guard++ < 6)
                {
                    acc -= StepTime;
                    for (int i = 0; i < sim.players.Count; i++) if (i != me) sim.ApplyBot(i, sim.Bot(i));
                    Advance();
                    foreach (var e in sim.events) OnEvent(e.at, e.kind, e.text, e.ids.Select(Seat).ToArray(), HitInfo.Of(e));
                    sim.events.Clear();
                }
                if (sim.done) Finish();
            }
            Draw(trainingPaused ? 0f : dt, Mathf.Clamp01(acc / StepTime));
            UpdateHud();
        }

        int Seat(string id) => System.Array.IndexOf(ids, id);

        FightInput StickInput() => new FightInput { x = hud.Stick.x, y = -hud.Stick.y, hb = hud.Held("b") };

        void LocalControls()
        {
            sim.inputs[me] = StickInput();
            if (hud.Pressed("a")) sim.Press(me, "a");
            if (hud.Pressed("b")) sim.Press(me, "b");
            if (hud.Pressed("j")) sim.Press(me, "n", 1);
            if (hud.Pressed("d")) sim.Press(me, "n", 2);
            if (hud.Pressed("t")) sim.Press(me, "n", 3);
        }

        /// <summary>One rules step; the views keep where everyone was for smooth drawing in between.</summary>
        void Advance()
        {
            Remember();
            sim.Advance();
        }

        // ---- events: sounds, toasts, effects -------------------------------------------------

        /// <summary>Contact details of an event (MatchHit in the rules); <c>cls</c> is empty when the event has none.</summary>
        struct HitInfo
        {
            public string by, move, cls; public float x, y;
            public bool Has => !string.IsNullOrEmpty(cls);
            public static HitInfo Of(FightEvent e) => e.hasHit ? new HitInfo { by = e.by, move = e.move, cls = e.cls, x = (float)e.x, y = (float)e.y } : default;
            public static HitInfo Of(OnlineHit h) => h != null && !string.IsNullOrEmpty(h.cls) ? new HitInfo { by = h.by, move = h.move, cls = h.cls, x = h.x, y = h.y } : default;
        }

        /// <summary>
        /// A contact (K06): sparks at the contact point, sound by class, a camera impulse only for heavy hits, and
        /// the hit stop of target and attacker (offline and online alike; the rules run on). Events without
        /// details (older rooms) fall back to the target's centre and the class of their kind.
        /// </summary>
        void Contact(string kind, int target, bool mine, Vector3 at, HitInfo hit)
        {
            string cls = hit.Has ? hit.cls : kind == "bighit" ? "heavy" : kind == "hit" ? "medium" : kind;
            if (!FightSim.HitFeel.TryGetValue(cls, out var feel)) return;
            var point = hit.Has ? W(hit.x, hit.y) : at;
            int by = hit.Has && hit.by != "" ? Seat(hit.by) : -1;
            bool near = mine || (by >= 0 && by == me);
            // Blows of the Schattenklan and the Flammenteufel strike sparks in their own light.
            Color? light = by >= 0 && sim.players[by].faction != "garde" ? Light(sim.players[by].faction) : null;
            switch (cls)
            {
                case "light": Fx.Sparks(point, light ?? Palette.Paper, feel.sparks); Sfx.Play("slap", near ? 0.8f : 0.5f, 1.05f); break;
                case "medium": Fx.Sparks(point, light ?? Palette.Accent, feel.sparks); Sfx.Play("punch", near ? 1f : 0.65f); break;
                case "heavy":
                    Fx.Sparks(point, light ?? Palette.Door, feel.sparks);
                    Fx.Shards(point, Palette.Player(views[target].seat.slot), 10);
                    Sfx.Play("smash", near ? 1f : 0.75f);
                    break;
                case "block": Fx.Sparks(point, Palette.Seesaw, feel.sparks); Sfx.Play("guard", near ? 0.9f : 0.6f); break;
                case "parry": Fx.Sparks(point, Palette.Seesaw, feel.sparks); Fx.Glow(point, Palette.Paper, 6); Sfx.Play("parry", near ? 1f : 0.6f); break;
                case "break": Fx.Shards(point, Palette.Seesaw, feel.sparks); Sfx.Play("shatter"); break;
            }
            // Blades and fire are heard on top of the blow.
            if (hit.Has && cls is "light" or "medium" or "heavy")
            {
                if (hit.move.StartsWith("sword")) Sfx.Play("cut", near ? 0.8f : 0.45f);
                else if (cls != "light" && by >= 0 && sim.players[by].faction != "garde") Sfx.Play(sim.players[by].faction == "flammen" ? "fire" : "blade", near ? 0.45f : 0.25f, 1.15f);
            }
            ContactPose(target, by, cls, hit.move);
            if (feel.shake > 0) Shake((float)feel.shake * (near ? 1.4f : 1f));
            HoldPose(target, cls);
            HoldPose(by, cls);
        }

        /// <summary>One event of the rules (local) or of the room (online); seats as indices (−1 unknown).</summary>
        void OnEvent(double time, string kind, string text, int[] who, HitInfo hit = default)
        {
            int a = who.Length > 0 ? who[0] : -1;
            bool mine = a >= 0 && a == me;
            combo.Observe(kind, a, mine, hit.by, time);
            var at = a >= 0 ? Center(a) : Vector3.zero;
            switch (kind)
            {
                case "hit":
                case "bighit":
                case "block":
                case "break":
                    if (a < 0) break;
                    Contact(kind, a, mine, at, hit);
                    if (kind == "break" && mine) hud.Toast("Schild gebrochen!", Palette.Warn, 1f);
                    break;
                case "out":
                case "lost":
                    KnockOut(a, kind == "lost");
                    break;
                case "pickup":
                    Sfx.Play("chime", mine ? 0.8f : 0.3f, 1.3f);
                    if (mine) hud.Toast(text, Palette.Accent, 0.8f);
                    break;
                case "spawn": Sfx.Play("blip", 0.5f, 0.8f); break;
                case "heal":
                    Fx.Glow(at, Palette.Goo, 16); Sfx.Play("chime", 0.8f, 1.6f);
                    if (mine) hud.Toast(text, Palette.Goo, 0.9f);
                    break;
                case "empty": if (mine) { hud.Toast(text, Palette.Paper, 0.8f); Sfx.Play("blip", 0.5f, 0.6f); } break;
                case "reload": Sfx.Play("reload", mine ? 1f : 0.5f); break;
                case "shot": Sfx.Play("shot", mine ? 1f : 0.55f); break;
                case "spell": Sfx.Play("spell", mine ? 1f : 0.55f); break;
                case "throw": Sfx.Play("heave", mine ? 0.9f : 0.5f, 1.1f); break;
                case "ledge": Sfx.Play("grab", mine ? 0.9f : 0.4f); break;
                case "win":
                    hud.Toast("Spiel!", Palette.Accent, 1.4f);
                    Sfx.Play("fanfare", 0.8f);
                    if (a >= 0) Fx.Confetti(at + Vector3.up, 50);
                    break;
            }
        }

        void KnockOut(int a, bool lost)
        {
            if (a < 0) return;
            var v = views[a];
            // The burst sits where the fighter left the screen, in the fighter's colour.
            var exit = ClampToView(v.root.position);
            Fx.Splash(exit, Palette.Player(v.seat.slot), 40);
            Fx.Sparks(exit, Palette.Accent, 30);
            Sfx.Play("ko");
            Shake(0.6f);
            string who = a == me ? "Du" : v.seat.name;
            if (lost) hud.Toast(a == me ? "Du bist raus!" : $"{who} ist raus!", Palette.Warn, 1.4f);
            else hud.Toast(a == me ? "K.o.! Gleich geht's weiter" : $"{who}: K.o.!", a == me ? Palette.Warn : Palette.Accent, 1f);
        }

        // ---- HUD ------------------------------------------------------------------------------

        void UpdateHud()
        {
            double left = System.Math.Max(0, sim.seconds * 1000 - sim.time) / 1000;
            int s = Mathf.CeilToInt((float)left);
            hud.SetChip("time", $"{s / 60}:{s % 60:00}");
            SetTimer((float)(left / sim.seconds));
            var own = Own;
            UpdateReadout(own);
            if (own != null)
            {
                var label = hud.Root.Q("btn-t")?.Q<Label>();
                if (label != null) label.text = own.weapon != "" ? "Werfen" : "Aufheben";
                hud.SetActionEnabled("t", own.weapon != "" || sim.NearestItem(own) != null);
                hud.SetActionEnabled("j", own.ground >= 0 || own.airJumps > 0 || own.ledge != 0);
            }
            if (phase == Phase.Play || Online) hud.SetControlsVisible(ControlsVisible && phase == Phase.Play);
            UpdateCards();
        }

        protected override List<(Seat seat, string value)> Ranking() =>
            sim.Standings().Select(b => (seats[b.slot], b.outAt >= 0 ? $"ausgeschieden · {b.kos} K.o." : $"{b.lives} Leben · {Mathf.RoundToInt((float)b.dmg)} % · {b.kos} K.o.")).ToList();

        protected override bool SamePlace(Seat a, Seat b) => FightSim.SamePlace(sim.players[a.index], sim.players[b.index]);
    }
}

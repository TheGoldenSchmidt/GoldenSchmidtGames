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
    public partial class FightGame : MatchGame, IOnlineMatch
    {
        const float StepTime = FightSim.StepMs / 1000f;
        /// <summary>Test area: three lives, four minutes.</summary>
        const int LocalLives = 3;
        const double LocalMinutes = 4;

        FightSim sim;
        float acc;
        int me;
        bool built;
        string[] ids;

        protected override string GameName => "Super Schulterkampf";
        protected override string Intro => "Oben + Angriff für den Kinnhaken. Schräg oben, seitlich oder unten trittst du. Block schützt oben, unten + Block schützt tief, oben + Block pariert. Spezial im Stand für Superschlag, ab halber Ladung für Sonnenpuls, bei voller Ladung für Sonnenbeben.";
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
            sim = new FightSim(ids, lives, minutes, (uint)System.Environment.TickCount);
            acc = 0f;
        }

        void BuildHud()
        {
            hud.AddChip("time", "4:00");
            // Right thumb: bottom row Block · Sprung · Angriff, above Aufheben · Spezial (held to charge).
            hud.AddAction("d", Hud.Icon.Duck, "Block", Hud.Tone.Stone);
            hud.AddAction("j", Hud.Icon.Jump, "Sprung", Hud.Tone.Cyan);
            hud.AddAction("a", Hud.Icon.Shove, "Angriff", Hud.Tone.Gold);
            hud.AddAction("t", Hud.Icon.Grab, "Aufheben", Hud.Tone.Stone);
            hud.AddAction("b", Hud.Icon.Dive, "Spezial", Hud.Tone.Pink);
            // Held sideways the HUD is low: a fighter's thumb arc around the big attack button.
            var box = hud.Root.Q("actions");
            if (box != null) { box.style.width = 300; box.style.height = 180; box.style.right = 12; box.style.bottom = 10; }
            Place("a", 86, 0, 0);
            Place("j", 66, 96, 0);
            Place("b", 66, 4, 98);
            Place("d", 72, 86, 78);
            Place("t", 62, 172, 2);
            BuildCards();
        }

        void Place(string id, float px, float right, float bottom)
        {
            var e = hud.Root.Q("btn-" + id);
            if (e == null) return;
            e.style.position = Position.Absolute;
            e.style.right = right; e.style.bottom = bottom;
            e.style.marginLeft = e.style.marginRight = e.style.marginTop = e.style.marginBottom = 0;
            e.style.width = px; e.style.height = px;
            e.style.borderTopLeftRadius = e.style.borderTopRightRadius = e.style.borderBottomLeftRadius = e.style.borderBottomRightRadius = px / 2f;
            var label = e.Q<Label>();
            if (label != null && px < 80) { label.style.fontSize = 9; label.style.marginTop = 0; }
            var icon = e.Q(className: "gsg-action__icon");
            if (icon != null && px < 80) { icon.style.width = 30; icon.style.height = 26; }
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
                    foreach (var e in sim.events) OnEvent(e.kind, e.text, e.ids.Select(Seat).ToArray());
                    sim.events.Clear();
                }
                if (sim.done) Finish();
            }
            Draw(dt, Mathf.Clamp01(acc / StepTime));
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

        /// <summary>One event of the rules (local) or of the room (online); seats as indices (−1 unknown).</summary>
        void OnEvent(string kind, string text, int[] who)
        {
            int a = who.Length > 0 ? who[0] : -1;
            bool mine = a >= 0 && a == me;
            var at = a >= 0 ? Center(a) : Vector3.zero;
            switch (kind)
            {
                case "hit":
                    Fx.Sparks(at, Palette.Paper, 10);
                    Sfx.Play("hit", mine ? 0.9f : 0.5f, Random.Range(1.1f, 1.3f));
                    HitPose(a, false);
                    if (mine) Shake(0.12f);
                    break;
                case "bighit":
                    if (a < 0) break;
                    Fx.Sparks(at, Palette.Accent, 22);
                    Fx.Shards(at, Palette.Player(views[a].seat.slot), 10);
                    Sfx.Play("thud", 1f, 0.9f);
                    Sfx.Play("hit", mine ? 1f : 0.7f, 0.8f);
                    HitPose(a, true);
                    Shake(mine ? 0.5f : 0.3f);
                    if (!Online) Fx.HitStop(0.07f);
                    break;
                case "block": if (a >= 0) views[a].blockedAt = sim.time; Fx.Sparks(at, Palette.Seesaw, 8); Sfx.Play("click", 0.8f, 0.7f); break;
                case "break":
                    Fx.Shards(at, Palette.Seesaw, 18); Sfx.Play("break", 0.9f);
                    if (mine) hud.Toast("Schild gebrochen!", Palette.Warn, 1f);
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
                case "reload": Sfx.Play("click", mine ? 0.9f : 0.4f, 1.4f); break;
                case "shot": Sfx.Play("blip", mine ? 0.7f : 0.35f, 1.8f); break;
                case "spell": Sfx.Play("whoosh", mine ? 0.8f : 0.4f, 1.6f); break;
                case "throw": Sfx.Play("whoosh", mine ? 0.7f : 0.35f, 1.2f); break;
                case "ledge": Sfx.Play("click", mine ? 0.6f : 0.25f, 0.9f); break;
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
            Sfx.Play("rumble", 0.7f, 1.3f);
            Sfx.Play("whoosh", 0.9f, 0.8f);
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
            if (own != null)
            {
                var special = hud.Root.Q("btn-b")?.Q<Label>();
                if (special != null) special.text = own.act == "charge" && own.ground >= 0 && own.weapon == "" && FightSim.StickDir(hud.Stick.x, -hud.Stick.y) == 0
                    ? (sim.time - own.actAt >= FightSim.ChargeMax / 2 ? "Puls" : "Schlag") : own.act == "sunQuake" ? "Beben" : "Spezial";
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

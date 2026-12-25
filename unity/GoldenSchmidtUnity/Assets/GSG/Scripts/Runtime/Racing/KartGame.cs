using System.Collections.Generic;
using GSG.ConsoleEdition;
using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// GoldenSchmidts Kart Adventure: three laps with items, luck and forge hammers against bots, on the console
    /// also for two on a split screen. All rules are in <see cref="KartSim"/>; this class feeds and draws it.
    /// Partial: world in KartGame.World.cs, karts and items in KartGame.Views.cs, HUD in KartGame.Hud.cs.
    /// </summary>
    public partial class KartGame : RaceGame
    {
        protected override string GameName => "GoldenSchmidts Kart Adventure";
        protected override RaceChoice Choice => RaceChoice.Kart;
        protected override (string, System.Action)? PauseExtra => ("Items ansehen", () => KartCodex.Open(hud)); // „Neu starten“ already leads back to the choice of tracks.
        protected override string Kicker => "Du gegen 5 Bots";
        protected override int PlayerCount => 6;
        protected override string Intro => "Halte „Drift“ in der Kurve, bis der Auspuff glüht.";
        protected override string ResultText => ""; // Six rows need the whole panel in landscape.

        public KartSim Sim => sim;
        ConsoleStart console;
        bool OnTV => console != null;
        KartSim sim;
        RaceInput[] inputs;
        int humans = 1;
        float lag, pressedAt = -99f, countdown, ended = -1f;
        int count;
        bool resultShown;

        protected override void Start()
        {
            console = ConsoleStart.Current;
            if (!OnTV) { base.Start(); return; }
            Sfx.Ensure(); Fx.Ensure();
            humans = console.Flow.Two ? 2 : 1;
            seats = new List<Seat>();
            var bots = GameCast.For(PlayerCount - 2, console.Flow.FigureId(0), console.Flow.FigureId(1));
            for (int i = 0; i < PlayerCount; i++)
            {
                // Alone, the figure of the free seat drives along as the first bot.
                string id = i < 2 ? console.Flow.FigureId(i) : bots[i - 2];
                seats.Add(new Seat { slot = i, index = i, isPlayer = i < humans, figureId = id, name = GameCast.NameOf(id) });
            }
            Setup();
            console.Flow.AttachRace();
            Sfx.Instance.StartLoops();
            countdown = 3.4f; count = 4;
        }

        protected override void Setup()
        {
            LoadTrack();
            // Six karts, fewer figures: the second one of a figure gets a number, so standings stay readable.
            if (!Online) for (int i = humans; i < seats.Count; i++) { string plain = seats[i].name; int same = seats.FindAll(s => s.index < i && (s.name == plain || s.name.StartsWith(plain + " "))).Count; if (same > 0) seats[i].name = $"{plain} {same + 1}"; }
            sim = Online ? new KartSim(track, seats.Count, 1, (uint)(MatchBridge.Setup.seed * 7 + roomSeats[0])) : new KartSim(track, PlayerCount, humans, (uint)Random.Range(1, 1 << 24));
            if (Online)
            {
                sim.Join(roomSeats, people); sim.Lead(pilot);
                for (int i = 0; i < seats.Count; i++) if (KnownTime(i) > 0f) sim.Arrived(sim.karts[i], KnownTime(i));
            }
            inputs = new RaceInput[humans];
            BuildWorld();
            BuildViews();
            focus = views[0].car.transform;
            if (!OnTV) BuildTouch();
            BuildHud();
            Draw(0f);
            foreach (var c in cams) c.Snap();
        }

        void BuildTouch()
        {
            hud.Root.AddToClassList("gsg-root--wide");
            hud.AddAction("item", Hud.Icon.Spark, "Item", Hud.Tone.Cyan);
            hud.AddAction("drift", Hud.Icon.Turn, "Drift", Hud.Tone.Gold);
        }

        protected override void OnBegin()
        {
            pressedAt = -99f;
            if (!Online) return;
            names = new RaceNames(face);
            for (int i = 1; i < seats.Count; i++) if (roomSeats[i] < people) names.Add(seats[i], views[i].car.transform);
            JoinRoom();
        }

        // ---- a race of the room ------------------------------------------------------------------

        protected override bool ControlsVisible => !sim.karts[0].finished;
        protected override void Lead(bool on) => sim.Lead(on);
        protected override void Hear(float[] rows, float[] events, float late) => sim.Hear(rows, events, late);
        protected override void Report(List<float> rows, List<float> events) { sim.Report(rows); events.AddRange(sim.wire); sim.wire.Clear(); }
        protected override void Resume(RaceRows last)
        {
            sim.Hear(last.rows, null, 0f);
            for (int at = 0; at + RaceGuest.Fields <= last.rows.Length; at += RaceGuest.Fields)
                if ((int)last.rows[at] == roomSeats[0]) { sim.Return(sim.karts[0], last.rows[at + 13]); views[0].Remember(); cams[0].Snap(); }
        }

        /// <summary>The clock of the room counts, not the frames of this phone.</summary>
        void AdvanceOnline()
        {
            float behind = RaceClock - sim.Clock;
            if (behind > 0.35f) { sim.Skip((int)((behind - 0.05f) / KartSim.Dt)); behind = RaceClock - sim.Clock; }
            lag = 0f; Advance(Mathf.Max(0f, behind));
            foreach (var k in sim.karts) if (k.finished && k.controller != KartSim.Away) TellGoal(k.index, k.time);
            TellRoom();
        }

        protected override void OnPlay()
        {
            // Drift tapped on the „1“ gives a flying start.
            sim.Launch(0, pressedAt < 0f ? -1f : Time.time - pressedAt);
            sim.running = true;
        }

        protected override List<(Seat, string)> Ranking()
        {
            sim.Close();
            var order = new List<Kart>(sim.karts); order.Sort((a, b) => a.place - b.place);
            return order.ConvertAll(k => (seats[k.index], RaceUi.Time(k.time)));
        }

        protected override void Restart() { Sfx.Instance.Tempo(1f); OtherTrack(); }

        /// <summary>Points for this race and the standings; the places come from <paramref name="ranking"/>.</summary>
        List<(Color, string, string)> CupRows(List<(Seat seat, string value)> ranking)
        {
            Cup.Score(ranking.ConvertAll(r => r.seat.index));
            return Cup.Order(seats.Count).ConvertAll(i => (seats[i].Color, seats[i].name, $"{Cup.total[i]} (+{Cup.last[i]})"));
        }

        string CupHeading()
        {
            int first = Cup.Order(seats.Count)[0];
            if (!Cup.Last) return $"{track.name}: {(humans > 1 ? "Zwischenstand" : $"Platz {sim.karts[0].place}")}";
            return first == 0 && humans == 1 ? "Der Pokal gehört dir!" : $"{seats[first].name} gewinnt den Grand Prix";
        }

        protected override void ShowResult(string heading, List<(Seat seat, string value)> order)
        {
            if (Cup == null) { base.ShowResult(heading, order); return; }
            var rows = CupRows(order);
            panel = hud.Panel(CupLine, CupHeading(), null, CupButtons());
            foreach (var (color, name, value) in rows) hud.AddRow(panel, color, name, value);
        }

        bool Live => OnTV ? console.Flow.Screen == Page.Duel : phase == Phase.Play || phase == Phase.Ended;

        RaceInput ReadInput(int i)
        {
            if (OnTV)
            {
                ref var p = ref console.Flow.Race[i];
                var pad = new RaceInput { steer = p.steer, gas = p.gas, brake = p.brake && !p.gas, drift = p.drift, item = p.item, back = p.back };
                return pad;
            }
            float x = Mathf.Clamp(hud.Stick.x * 1.15f, -1f, 1f);
            return new RaceInput { steer = Mathf.Sign(x) * Mathf.Pow(Mathf.Abs(x), 1.25f), gas = true, drift = hud.Held("drift"), item = hud.Held("item"), back = hud.Stick.y < -0.55f };
        }

        void Update()
        {
            if (sim == null) return;
            float dt = Mathf.Min(Time.deltaTime, 0.1f);
            if (!OnTV && phase == Phase.Countdown && hud.Pressed("drift")) pressedAt = Time.time;
            if (OnTV && Live && countdown > 0f) CountDown(dt);
            if (Live && dt > 0f && sim.running) { if (Online) AdvanceOnline(); else Advance(dt); }
            Draw(dt);
            TickHud(dt);
            if (Online) { names?.Tick(cams[0].view, 1.9f, phase == Phase.Play); return; }
            if (ended < 0f && Finished()) ended = 0f;
            if (ended < 0f || resultShown || !Live) return;
            ended += dt;
            if (ended < 3.2f) return;
            resultShown = true;
            Sfx.Instance.Tempo(1f);
            if (!OnTV) { Finish(); return; }
            var rows = new List<(uint, string, string)>(); var ranking = Ranking();
            if (Cup != null)
            {
                foreach (var (color, name, value) in CupRows(ranking)) rows.Add((RaceUi.Rgb(color), name, value));
                console.Flow.RaceResult(CupHeading(), Cup.Last ? CupLine + " · " + track.name : CupLine, rows.ToArray(), Cup.Last ? "Neuer Grand Prix" : "Nächstes Rennen");
                return;
            }
            foreach (var (seat, value) in ranking) rows.Add((RaceUi.Rgb(seat.Color), seat.name, value));
            int place = Mathf.Min(sim.karts[0].place, humans > 1 ? sim.karts[1].place : 99);
            var ahead = humans > 1 && sim.karts[1].place < sim.karts[0].place ? seats[1] : seats[0];
            console.Flow.RaceResult(humans > 1 ? $"{ahead.name} liegt vorn" : place == 1 ? "Gewonnen!" : $"Platz {place}", $"{track.name} · {sim.laps} Runden", rows.ToArray(), "Revanche");
        }

        bool Finished() { for (int i = 0; i < humans; i++) if (!sim.karts[i].finished) return false; return true; }

        void CountDown(float dt)
        {
            for (int i = 0; i < humans; i++) { ref var p = ref console.Flow.Race[i]; if (p.gas && !gasBefore[i]) gasAt[i] = Time.time; gasBefore[i] = p.gas; }
            countdown -= dt;
            int n = Mathf.CeilToInt(countdown / 0.8f);
            if (n < count && n is > 0 and < 4) { Announce(n.ToString(), Palette.Paper, 0.5f); Sfx.Play("tick"); }
            count = Mathf.Min(count, n);
            if (countdown > 0f) return;
            Announce("Los!", Palette.Accent, 0.6f); Sfx.Play("sting");
            for (int i = 0; i < humans; i++) sim.Launch(i, gasBefore[i] ? Time.time - gasAt[i] : -1f);
            sim.running = true;
        }

        readonly float[] gasAt = { -99f, -99f };
        readonly bool[] gasBefore = new bool[2];

        void Advance(float dt)
        {
            lag += dt;
            for (int i = 0; i < humans; i++) inputs[i] = ReadInput(i);
            while (lag >= KartSim.Dt)
            {
                lag -= KartSim.Dt;
                foreach (var v in views) v.Remember();
                sim.Step(inputs);
                if (sim.news.Count == 0) continue;
                foreach (var n in sim.news) React(n);
                sim.news.Clear();
            }
        }

        /// <summary>Loudness of an event: own karts full, others by their distance to the nearest player.</summary>
        float Near(int kart)
        {
            if (kart < humans) return 1f;
            float best = 99f;
            for (int i = 0; i < humans; i++) best = Mathf.Min(best, (views[kart].car.transform.position - views[i].car.transform.position).magnitude);
            return Mathf.Clamp01(1f - best / 32f) * 0.55f;
        }

        void React(KartNews n)
        {
            var view = views[n.kart]; var at = view.car.transform.position; float near = Near(n.kart); bool own = n.kart < humans;
            void Sound(string name, float volume, float pitch = 1f) { if (near > 0.03f) Sfx.Play(name, volume * near, pitch); }
            var kart = own ? huds[n.kart] : null;
            switch (n.kind)
            {
                case KartEvent.Hop: Sound("jump", 0.8f, 1.1f); break;
                case KartEvent.DriftStart: Sound("chirp", 0.7f); break;
                case KartEvent.DriftLevel: Sound("blip", 0.7f, 0.8f + 0.25f * n.value); view.Sparks(16, Palette.DriftSparks[n.value - 1]); break;
                case KartEvent.DriftBoost: Sound("boost", 0.6f + 0.1f * n.value, 1.25f - 0.08f * n.value); view.flame = Palette.DriftSparks[n.value - 1]; view.Sparks(12, view.flame);
                    if (own) cams[n.kart].Kick(0.5f + 0.2f * n.value); kart?.Say(n.value == 3 ? "Mega-Turbo!" : n.value == 2 ? "Super-Turbo!" : "Drift-Turbo!", Palette.DriftSparks[n.value - 1], 0.6f); break;
                case KartEvent.Pad: case KartEvent.Boost: case KartEvent.Slipstream: Sound("boost", 0.8f, 1.1f); if (own) cams[n.kart].Kick(0.7f); if (n.kind == KartEvent.Slipstream) kart?.Say("Windschatten!", Palette.Tile, 0.8f); break;
                case KartEvent.StartBoost: Sound("boost", 1f, 0.95f); if (own) cams[n.kart].Kick(1f); kart?.Say("Blitzstart!", Palette.Accent, 1f); break;
                case KartEvent.StartStall: Sound("susp", 0.8f, 0.8f); Sound("lose", 0.4f, 1.4f); kart?.Say("Abgewürgt", Palette.Warn, 1f); Fx.Dust(at + Vector3.up * 0.4f, Palette.Stone2, 14); break;
                case KartEvent.Coin: Sound("coin", 0.8f); Fx.Sparks(at + Vector3.up * 0.6f, Palette.Accent, 5); break;
                case KartEvent.CoinsLost: Sound("coin", 0.8f, 0.8f); for (int i = 0; i < n.value; i++) Fx.Shards(at + Vector3.up * 0.6f, Palette.Gold, 2); break;
                case KartEvent.Box: Sound("box", 0.9f); Fx.Shards(at + Vector3.up * 0.7f, Palette.Rune, 12); Fx.Shards(at + Vector3.up * 0.7f, Palette.Door, 8); break;
                case KartEvent.ItemReady: if (own) Sound("chime", 0.7f, 1.2f); break;
                case KartEvent.Use: Used(n, view, Sound); break;
                case KartEvent.Hit: Sound(n.value == (int)KartItem.Anvil ? "anvil" : "bump", 1f); if (n.value == (int)KartItem.Anvil) { Fx.Dust(at, Palette.Stone2, 18); if (near > 0.2f) Fx.Shake(0.7f); } break;
                case KartEvent.Spin:
                    Sound("spin", 1f); Fx.Sparks(at + Vector3.up * 0.4f, Palette.Accent, 10); view.car.Bump(1.5f);
                    if (own) { Fx.Shake(0.5f); kart.Say("Erwischt!", Palette.Warn, 0.8f); }
                    if (n.other >= 0 && n.other < humans && n.other != n.kart) huds[n.other].Say($"{seats[n.kart].name} getroffen!", Palette.TileSafe, 1f);
                    break;
                case KartEvent.Squash: Sound("squash", 1f); Fx.Dust(at, Palette.Paper, 16); if (own) { Fx.Shake(0.8f); kart.Say("Platt!", Palette.Warn, 0.8f); } break;
                case KartEvent.Block: Sound("parry", 0.9f); Fx.Sparks(at + Vector3.up * 0.8f, Palette.Gold, 14); break;
                case KartEvent.Bump: Sound("bump", 0.7f, 1.1f); view.car.Bump(0.5f); if (n.other >= 0) Fx.Sparks((at + views[n.other].car.transform.position) / 2f + Vector3.up * 0.4f, Palette.Paper, 4); break;
                case KartEvent.Wall: Sound("bump", 0.9f, 0.85f); Fx.Sparks(at + Vector3.up * 0.3f, Palette.Warn, 8); if (own) Fx.Shake(0.2f); break;
                case KartEvent.Land: Sound("susp", 0.8f); view.car.Bump(1.6f); Fx.Dust(at, Palette.IsleSand, 10); if (own) Fx.Shake(0.15f); break;
                case KartEvent.Trick: Sound("spring", 0.7f, 1.25f); view.Trick(); Fx.Sparks(at + Vector3.up * 0.4f, Palette.Accent, 10); break;
                case KartEvent.Fall: Sound("lose", 0.5f, 1.3f); if (at.y < 1f) { Sound("splash", 0.9f); Fx.Splash(at, Palette.Tile, 24); } break;
                case KartEvent.Respawn: Sound("blip", 0.6f); view.Remember(); if (own) cams[n.kart].Snap(); break;
                case KartEvent.Shrunk: Sound("zap", 0.8f, 1.2f); Fx.Glow(at + Vector3.up * 0.5f, Palette.Door, 12); if (own) { kart.Say("Geschrumpft!", Palette.Door, 1f); Fx.Shake(0.4f); } break;
                case KartEvent.Dice: kart?.Rolled(n.value); Sound(n.value == 1 ? "lose" : n.value == 6 ? "fanfare" : "chime", 0.8f); if (n.value != 1) Fx.Confetti(at + Vector3.up * 1.2f, 20); break;
                case KartEvent.Swap:
                    Sound("vanish", 1f, 0.8f); views[n.other].Remember(); view.Remember();
                    foreach (int i in new[] { n.kart, n.other }) { Fx.Glow(views[i].car.transform.position, Palette.Hold, 16); if (i < humans) cams[i].Snap(); }
                    break;
                case KartEvent.Lap: if (own) { Sfx.Play("sting", 0.8f); kart.Say(n.value == sim.laps ? "Letzte Runde!" : $"Runde {n.value}", Palette.Accent, 1.4f); } break;
                case KartEvent.GoldRush: Sfx.Instance.Tempo(1.12f); foreach (var h in huds) h.Rush(); break;
                case KartEvent.LuckField:
                    var face = (LuckFace)n.value; var tint = LuckTint(face);
                    Sound(face == LuckFace.Blank ? "lose" : face == LuckFace.Coins ? "coin" : "chime", 0.7f, face == LuckFace.Blank ? 1.6f : 1.3f); Fx.Sparks(at + Vector3.up * 0.5f, tint, 12);
                    if (face == LuckFace.Coins) Fx.Shards(at + Vector3.up * 0.6f, Palette.Gold, 8);
                    kart?.Say(face switch { LuckFace.Turbo => "Turbo!", LuckFace.Coins => "Münzen!", LuckFace.Item => "Item!", _ => "Niete!" }, face == LuckFace.Blank ? Palette.Warn : tint, 0.8f); break;
                case KartEvent.Bounce: Sound("spring", 1f, 0.9f); Fx.Dust(at, Palette.Paper, 10); Drummed(at); if (own) cams[n.kart].Kick(0.4f); break;
                case KartEvent.CannonIn: Sound("reload", 1f, 0.7f); kart?.Say("Festhalten!", Palette.Accent, 0.5f); break;
                case KartEvent.CannonOut:
                    Sound("burst", 1f); Sound("boost", 0.8f, 0.9f); Fx.Dust(at, Palette.Paper, 26); Fx.Glow(at, Palette.LavaGlow, 14);
                    if (own) { cams[n.kart].Kick(1f); Fx.Shake(0.6f); } break;
                case KartEvent.Glide: Sound("whoosh", 0.8f, 1.7f); kart?.Say("Segeln!", Palette.Tile, 0.7f); break;
                case KartEvent.GlideEnd: Sound("susp", 0.7f, 1.1f); Fx.Dust(at, Palette.Paper, 8); break;
                case KartEvent.MagnetHit: Sound("zap", 0.5f, 1.6f); Sound("boost", 0.7f, 1.1f); Fx.Glow(at + Vector3.up * 0.4f, Palette.PartMagnet, 14); if (own) { cams[n.kart].Kick(0.5f); kart.Say("Magnet-Turbo!", Palette.Hold, 0.7f); } break;
                case KartEvent.BarrelHit: Sound("break", 0.9f, 0.9f); Fx.Shards(at + Vector3.up * 0.8f, Palette.IslePlank, 16); break;
                case KartEvent.Finish:
                    if (!own) break;
                    kart.Say(n.value == 1 ? "Sieg!" : $"Platz {n.value}", n.value <= 3 ? Palette.Accent : Palette.Paper, 2.4f);
                    if (OnTV) Sfx.Play(n.value == 1 ? "fanfare" : "sting"); else { Sfx.Play("sting"); hud.SetControlsVisible(false); } Fx.Confetti(at + Vector3.up * 2f, 70);
                    view.car.Cheer(3f);
                    break;
            }
        }

        void Used(KartNews n, KartView view, System.Action<string, float, float> sound)
        {
            var at = view.car.transform.position;
            switch ((KartItem)n.value)
            {
                case KartItem.Nugget: case KartItem.TripleNugget: sound("heave", 0.9f, 1.1f); break;
                case KartItem.Tracker: sound("boost", 0.6f, 1.4f); break;
                case KartItem.Oil: sound("splash", 0.9f, 0.8f); break;
                case KartItem.Anvil: sound("warn", 0.8f, 1f); foreach (var h in huds) h.Say("Amboss!", Palette.Warn, 0.8f); break;
                case KartItem.Armor: sound("armor", 0.9f, 1f); Fx.Glow(at + Vector3.up * 0.6f, Palette.Gold, 20); break;
                case KartItem.Shrink: sound("zap", 1f, 1f); Fx.Shake(0.3f); break;
                case KartItem.Dice: sound("dice", 1f, 1f); break;
            }
        }

        void LateUpdate()
        {
            if (sim == null) return;
            float dt = Mathf.Clamp(Time.deltaTime, 0.0001f, 0.1f);
            for (int i = 0; i < cams.Count; i++) Look(i, dt);
        }

        void Look(int i, float dt)
        {
            var cam = cams[i]; var k = sim.karts[i];
            if (!OnTV && phase == Phase.Title)
            {
                float a = Fx.Reduced ? 0.5f : Time.unscaledTime * 0.1f; var mid = track.On(track.start - 10f, 0f);
                var from = mid + new Vector3(Mathf.Sin(a) * 13f, 5.5f, Mathf.Cos(a) * 13f);
                cam.transform.SetPositionAndRotation(from, Quaternion.LookRotation(mid + Vector3.up * 0.6f - from)); cam.Snap();
                return;
            }
            if (k.finished && !Fx.Reduced)
            {
                cam.Circle(views[i].Base, k.fwd.U(), sim.Clock - k.time, dt);
                return;
            }
            cam.Follow(views[i].Base, k.fwd.U(), k.up.U(), Mathf.Clamp01(k.speed / 40f), !k.body.grounded, dt);
        }
    }
}

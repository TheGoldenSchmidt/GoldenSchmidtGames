using System.Collections;
using System.Collections.Generic;
using GSG.ConsoleEdition;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>
    /// GoldenSchmidts Tricky Tracks: alone against the clock. Rules and driving are in <see cref="TrickyRun"/>
    /// (100 steps a second); this class feeds it with touch or gamepad, draws it and keeps the best run as ghost.
    /// Partial: world in TrickyGame.World.cs, HUD in TrickyGame.Hud.cs, Versus in TrickyGame.Duel.cs.
    /// </summary>
    public partial class TrickyGame : RaceGame
    {
        protected override string GameName => "GoldenSchmidts Tricky Tracks";
        protected override string Kicker => "Zeitfahren";
        protected override int PlayerCount => Mathf.Max(1, Choice.Versus);
        protected override string Intro => "Tippe in Kurven „Drift“ kurz an und lenke nach.";

        protected override RaceChoice Choice => RaceChoice.Tricky;
        protected override string RestartLabel => duel != null ? "Versus neu starten" : base.RestartLabel;
        protected override (string, System.Action)? PauseExtra => Cup != null ? null : ("Strecke wechseln", OtherTrack);
        string BestKey => "gsg.tricky." + track.id + ".";
        float turned;

        /// <summary>Editor checks: the test driver holds the wheel.</summary>
        [System.NonSerialized] public TrickyDriver autopilot;
        public TrickyRun Run => run;
        ConsoleStart console;
        bool OnTV => console != null;

        TrickyRun run;
        TrickyRun pace;
        Medals medals;
        RaceVehicle car, shadow;
        ChaseCam chase;
        RaceSound sound;
        List<GhostFrame> ghost;
        float best, lag, waiting, sinceFinish, air, slideFx, tempo = 1f;
        float[] bestSplits = System.Array.Empty<float>();
        System.Numerics.Vector3 lastPos, lastFwd, lastUp;
        int medalBefore;
        bool resultShown;

        protected override void Start()
        {
            console = ConsoleStart.Current;
            if (!OnTV) { base.Start(); return; }
            Sfx.Ensure(); Fx.Ensure();
            seats = new List<Seat> { new Seat { slot = Versus ? 0 : 4, index = 0, isPlayer = true, figureId = ConsoleFlow.Sun, name = "TheGoldenSchmidt" } };
            var others = GameCast.For(PlayerCount - 1, ConsoleFlow.Sun);
            for (int i = 1; i < PlayerCount; i++) seats.Add(new Seat { slot = i, index = i, isPlayer = true, figureId = others[i - 1] });
            Setup();
            console.Flow.AttachRace();
            Sfx.Instance.StartLoops();
            Again();
        }

        protected override void Setup()
        {
            LoadTrack();
            pace = TrickyDriver.Lap(track);
            medals = new Medals(pace.result);
            run = new TrickyRun(track);
            LoadBest();
            BuildWorld();
            if (Versus) { if (!Online) foreach (var s in seats) { s.name = $"Spieler {s.index + 1}"; s.isPlayer = true; } BuildDuel(); }
            else { car = BuildCar(seats[0], Palette.Wall, Palette.Accent); focus = car.transform; }
            BuildGhost();
            chase = ChaseCam.Create(); chase.seatAt = new Vector3(0f, 1.36f, -0.42f);
            sound = RaceSound.Create(transform, false);
            if (!OnTV) BuildTouch();
            BuildHud(OnTV ? console.FightLayer : hud.Root);
            Remember(); lag = 0f;
            Draw(0f);
            chase.Snap(); Look(0f);
        }

        void BuildTouch()
        {
            hud.Root.AddToClassList("gsg-root--wide");
            // In a Grand Prix and online every track is driven once, in Versus until the tank is empty.
            if (Cup == null && (!Online || duel != null)) hud.AddRoundButton("neustart", Hud.Icon.Turn, () => { if (Playing) Retry(); });
            hud.AddRoundButton("checkpoint", Hud.Icon.Left, () => { if (Playing && waiting <= 0f && !Watching) run.Respawn(); });
            hud.AddAction("brake", Hud.Icon.Dive, "Drift", Hud.Tone.Gold);
        }

        protected override void OnBegin() { ResetRun(); if (Online) JoinRivals(); }
        protected override void OnPlay() { waiting = 0f; }
        protected override List<(Seat, string)> Ranking() => new() { (seats[0], RaceUi.Time(run.result, true)) };

        void ResetRun()
        {
            run.Restart(); Remember(); lag = 0f; sinceFinish = 0f; air = 0f; tempo = 1f; resultShown = false;
            Sfx.Instance.Tempo(1f);
            car.ClearMarks();
            chase.Snap();
            ResetHud();
        }

        /// <summary>Immediately back to the start: a short „Bereit“ and off again.</summary>
        void Again()
        {
            if (panel != null) { hud.Close(panel); panel = null; }
            if (!OnTV) { hud.SetControlsVisible(true); phase = Phase.Play; }
            ResetRun();
            waiting = OnTV && run.falls == 0 && best <= 0f ? 1.6f : 0.9f;
            Say("Bereit …", Palette.Paper, waiting - 0.1f);
            Sfx.Play("tick");
        }

        protected override bool ControlsVisible => !run.finished && !Watching;

        /// <summary>„Neu starten“ in the pause menu needs no new title screen.</summary>
        protected override void Restart()
        {
            if (Cup != null) { OtherTrack(); return; }
            if (duel != null) { Rematch(); return; }
            Time.timeScale = 1f; Fx.Paused = false;
            Again();
        }

        bool Live => OnTV ? console.Flow.Screen == Page.Duel : phase == Phase.Play || phase == Phase.Ended;

        RaceInput ReadInput()
        {
            if (OnTV) { var p = console.Flow.Race[0]; return new RaceInput { steer = p.steer, gas = p.gas, brake = p.brake || p.drift }; }
            // Fine near the middle, full lock before the thumb reaches the rim.
            float x = Mathf.Clamp(hud.Stick.x * 1.15f, -1f, 1f);
            bool stop = hud.Held("brake");
            return new RaceInput { steer = Mathf.Sign(x) * Mathf.Pow(Mathf.Abs(x), 1.35f), gas = !stop, brake = stop };
        }

        void Update()
        {
            if (run == null) return;
            float dt = Mathf.Min(Time.deltaTime, 0.1f);
            if (OnTV) ReadPad();
            if (handing) { if (OnTV && Live) TakeTurn(); }
            else if (Online) { if (Playing && dt > 0f) { if (duel != null) AdvanceDuel(dt); else AdvanceOnline(dt); } }
            else if (Live && dt > 0f)
            {
                if (waiting > 0f)
                {
                    waiting -= dt;
                    if (waiting <= 0f) { Say("Los!", Palette.Accent, 0.6f); Sfx.Play("sting", 0.8f, 1.1f); }
                }
                else Advance(dt);
            }
            Draw(dt);
            TickHud(dt);
            if (Online) DrawRivals(dt);
            if (run.finished && Online) sinceFinish += dt;
            if (!run.finished || resultShown || !Live || Online || handing) return;
            sinceFinish += dt;
            if (sinceFinish <= 2.2f) return;
            if (duel != null) NextTurn(); else ShowResult();
        }

        void ReadPad()
        {
            ref var p = ref console.Flow.Race[0];
            if (p.restart) { p.restart = false; if (Live && Cup == null) Retry(); }
            if (p.respawn) { p.respawn = false; if (Live && waiting <= 0f) run.Respawn(); }
        }

        void Advance(float dt)
        {
            // Slow motion: the clock of the run slows down with the picture, so it costs no time.
            tempo = Mathf.MoveTowards(tempo, run.Pace, Time.deltaTime * 2.6f);
            lag += dt * tempo;
            var input = ReadInput();
            while (lag >= TrickyRun.Dt)
            {
                lag -= TrickyRun.Dt;
                Remember();
                run.Step(autopilot != null ? autopilot.Drive(run) : input);
                if (duel != null && !TickTank()) break;
                if (run.events.Count == 0) continue;
                foreach (var e in run.events) React(e);
                run.events.Clear();
            }
        }

        void Remember() { lastPos = run.car.body.pos; lastFwd = run.car.fwd; lastUp = run.car.up; }

        void React(TrickyEvent e)
        {
            var at = car.transform.position; var body = run.car.body;
            switch (e)
            {
                case TrickyEvent.Drift: if (body.spot.ground == Ground.Road) Sfx.Play("chirp", 0.7f); Fx.Dust(car.RearLeft, Palette.Paper, 4); Fx.Dust(car.RearRight, Palette.Paper, 4); break;
                case TrickyEvent.Boost: Sfx.Play("boost", 0.9f, 1.05f); chase.Kick(0.6f); Flames(8); break;
                case TrickyEvent.SuperBoost: Sfx.Play("boost", 1f, 0.85f); Sfx.Play("rumble", 0.4f, 1.3f); chase.Kick(1f); Flames(16); Fx.Shake(0.25f); break;
                case TrickyEvent.Wall:
                    Sfx.Play("crash", 0.9f); Fx.Sparks(at + body.spot.right.U() * Mathf.Sign(body.bumped) * 1f + Vector3.up * 0.4f, Palette.Warn, 14);
                    Fx.Shake(0.35f); break;
                case TrickyEvent.Land:
                    float hard = Mathf.Clamp01(body.landed / 16f);
                    Sfx.Play("susp", 0.4f + 0.6f * hard, 1.1f - 0.2f * hard); car.Bump(1.2f + 2.2f * hard); Fx.Shake(0.15f + 0.4f * hard);
                    Fx.Dust(car.RearLeft, Palette.LavaGlow, 6); Fx.Dust(car.RearRight, Palette.LavaGlow, 6);
                    if (air > 0.9f) Say($"{air.ToString("0.0", System.Globalization.CultureInfo.GetCultureInfo("de-DE"))} s Flug", Palette.Accent, 0.9f);
                    air = 0f; break;
                case TrickyEvent.Checkpoint: Split(run.splits.Count - 1); Sfx.Play("chime"); Flash(run.next - 1); break;
                case TrickyEvent.Fall: Sfx.Play("lose", 0.5f, 1.4f); Say("Abgestürzt", Palette.Warn, 0.6f); break;
                case TrickyEvent.Respawn: Remember(); lag = 0f; tempo = 1f; Sfx.Instance.Tempo(1f); chase.Snap(); car.ClearMarks(); Sfx.Play("blip"); air = 0f; break;
                case TrickyEvent.Finish: Goal(); break;
                case TrickyEvent.EngineOff: Sfx.Play("lose", 0.6f, 0.8f); Say("Motor aus!", Palette.PartEngine, 1f); foreach (var p in car.pipes) Fx.Dust(p.position, Palette.Stone2, 8); break;
                case TrickyEvent.EngineOn: Sfx.Play("boost", 0.8f, 1.1f); Say("Motor an!", Palette.TileSafe, 0.8f); chase.Kick(0.5f); Flames(10); break;
                case TrickyEvent.CockpitOn: Sfx.Play("whoosh", 0.7f, 1.8f); Say("Cockpitsicht", Palette.PartCockpit, 0.8f); break;
                case TrickyEvent.CockpitOff: Sfx.Play("whoosh", 0.5f, 1.4f); break;
                case TrickyEvent.SlowOn: Sfx.Play("whoosh", 1f, 0.45f); Sfx.Instance.Tempo(0.72f); Say("Zeitlupe", Palette.PartSlow, 1f); break;
                case TrickyEvent.SlowOff: Sfx.Instance.Tempo(1f); break;
            }
        }

        void Goal()
        {
            Split(run.splits.Count - 1);
            if (duel != null) EndLap(run.result);
            medalBefore = medals.Of(best);
            if (!OnTV) hud.SetControlsVisible(false);
            Sfx.Play("fanfare"); Fx.Confetti(car.transform.position + Vector3.up * 2f + car.transform.forward * 8f, 90);
            Fx.HitStop(0.08f);
            if (duel == null && (best <= 0f || run.result < best)) SaveBest();
        }

        void Flames(int n) { foreach (var p in car.pipes) { Fx.Sparks(p.position, Palette.Rune, n); Fx.Glow(p.position, Palette.LavaGlow, n / 2); } }

        /// <summary>Draws between the last two steps, so 60 pictures and 100 steps a second fit together.</summary>
        void Draw(float dt)
        {
            var c = run.car; var b = c.body; float k = Mathf.Clamp01(lag / TrickyRun.Dt);
            var pos = Vector3.Lerp(lastPos.U(), b.pos.U(), k);
            var fwd = Vector3.Slerp(lastFwd.U(), c.fwd.U(), k); var up = Vector3.Slerp(lastUp.U(), c.up.U(), k);
            car.transform.SetPositionAndRotation(pos, Quaternion.LookRotation(fwd, up));
            if (dt <= 0f) return;
            bool live = Live && waiting <= 0f; float slide = c.drifting ? Mathf.Clamp01(c.slip / 0.45f) : 0f, v = c.Speed / TrickyCar.TopSpeed;
            dt *= live ? tempo : 1f;
            if (Watching) WatchSound(dt);
            else if (!live) { sound.Drive(0f, waiting > 0f, 0f, false, false, dt); car.Animate(0f, 0f, 0f, 0f, dt); car.Burn(0f, Palette.LavaGlow); }
            else
            {
                if (!b.grounded) air += dt;
                car.Animate(c.ForwardSpeed, c.drifting ? c.steer * 0.6f - c.driftDir * 0.5f : c.steer, (c.drifting ? c.driftDir * -5f : 0f) - c.steer * 2.5f, b.grounded ? (c.turbo > 0f ? -3f : ReadBrake() ? 2.5f : -0.8f) : 0f, dt);
                car.Marks(b.grounded && c.drifting && b.spot.ground == Ground.Road);
                sound.Drive(v, !ReadBrake(), b.grounded ? slide : 0f, !b.grounded, c.turbo > 0f, dt, run.EngineOff && !run.finished, tempo, b.spot.ground is Ground.Dirt or Ground.Ice);
                car.Burn(c.turbo > 0f ? c.turboPower > 50f ? 1.15f : 0.85f : 0f, c.turboPower > 50f ? Palette.Rune : Palette.Hot);
                slideFx -= dt;
                if (slideFx <= 0f && b.grounded)
                {
                    slideFx = 0.045f;
                    if (c.drifting) { var smoke = b.spot.ground == Ground.Dirt ? Dirt : b.spot.ground == Ground.Ice ? Palette.Ice : Palette.WithAlpha(Palette.Paper, 0.75f); Fx.Dust(car.RearLeft, smoke, 1); Fx.Dust(car.RearRight, smoke, 1); }
                    else if (b.spot.ground == Ground.Dirt && c.Speed > 15f) Fx.Dust(Random.value < 0.5f ? car.RearLeft : car.RearRight, Dirt, 1);
                }
            }
            if (car.driver) car.driver.Tick(b.vel.U(), dt);
            DrawGhost();
            PulseWorld();
        }

        Color Dirt => track.theme == RaceTracks.FrostWorld ? Palette.FrostSnow : track.theme == RaceTracks.NeonWorld ? Palette.NeonTowerTop : Palette.IslePlank;

        bool ReadBrake() => OnTV ? console.Flow.Race[0].brake || console.Flow.Race[0].drift : hud.Held("brake");

        void LateUpdate() { if (run != null) Look(Mathf.Min(Time.deltaTime, 0.1f)); }

        void Look(float dt)
        {
            var c = run.car;
            if (phase == Phase.Title && !OnTV)
            {
                // Title: slow circle around the car on the start platform.
                float a = Fx.Reduced ? 0.6f : Time.unscaledTime * 0.12f;
                var at = car.transform.position + new Vector3(Mathf.Sin(a) * 7f, 2.6f, Mathf.Cos(a) * 7f);
                chase.transform.SetPositionAndRotation(at, Quaternion.LookRotation(car.transform.position + Vector3.up * 0.9f - at));
                chase.Snap();
                return;
            }
            if (Shown is { } other && other.guest.known)
            {
                var at = other.car.transform; float fast = other.guest.vel.Length(); chase.cockpit = false;
                chase.Follow(at.position, fast > 6f ? Vector3.Slerp(at.forward, other.guest.vel.U().normalized, 0.62f) : at.forward, at.up, Mathf.Clamp01(fast / 82f), (other.guest.state & Down) == 0, Mathf.Max(dt, 0.0001f), at.forward);
                return;
            }
            if (run.finished && sinceFinish > 0.4f && !Fx.Reduced)
            {
                chase.Circle(car.transform.position, car.transform.forward, sinceFinish - 0.4f, Mathf.Max(dt, 0.0001f));
                return;
            }
            // While driving the camera looks where the car goes; a drift therefore shows its side.
            var way = c.Speed > 6f ? Vector3.Slerp(c.fwd.U(), c.body.vel.U().normalized, 0.62f) : c.fwd.U();
            chase.cockpit = run.Cockpit && !run.finished;
            chase.Follow(car.transform.position, way, car.transform.up, Mathf.Clamp01(c.Speed / 82f), !c.body.grounded, Mathf.Max(dt, 0.0001f), car.transform.forward);
            // The own head would be in the picture.
            bool head = chase.Inside < 0.35f;
            float close = Mathf.Clamp01(chase.Inside * 2f - 1f);
            car.steering.localPosition = Vector3.Lerp(new Vector3(0f, 1.03f, -0.2f), new Vector3(0f, 0.97f, 0.24f), close); car.steering.localScale = Vector3.one * Mathf.Lerp(0.8f, 1f, close);
            car.steering.localRotation = Quaternion.Euler(24f, 0f, -80f * turned); turned = Mathf.Lerp(turned, c.drifting ? c.steer * 0.6f - c.driftDir * 0.5f : c.steer, 1f - Mathf.Exp(-12f * dt));
            if (car.driver && car.driver.gameObject.activeSelf != head) { car.driver.gameObject.SetActive(head); if (head) car.driver.Loop("drive", 0f); }
        }

        // ---- best run and ghost ------------------------------------------------------------------

        void LoadBest()
        {
            best = PlayerPrefs.GetFloat(BestKey + "zeit", 0f);
            var parts = PlayerPrefs.GetString(BestKey + "teile", "");
            var list = new List<float>();
            foreach (var p in parts.Split(';')) if (float.TryParse(p, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out float f)) list.Add(f);
            bestSplits = list.ToArray();
            if (bestSplits.Length != track.checkpoints.Count + 1) { best = 0f; bestSplits = System.Array.Empty<float>(); }
            ghost = pace.ghost;
        }

        void SaveBest()
        {
            best = run.result; bestSplits = run.splits.ToArray();
            ghost = new List<GhostFrame>(run.ghost);
            PlayerPrefs.SetFloat(BestKey + "zeit", best);
            PlayerPrefs.SetString(BestKey + "teile", string.Join(";", System.Array.ConvertAll(bestSplits, s => s.ToString("R", System.Globalization.CultureInfo.InvariantCulture))));
            PlayerPrefs.Save();
        }

        void BuildGhost()
        {
            shadow = RaceGarage.Arrow(world, Palette.Rune, Palette.Paper, true);
            var glow = Kit.Toon(Color.Lerp(Palette.Rune, Palette.Night, 0.25f), 0f, 0.9f, Palette.Rune * 0.35f);
            foreach (var r in shadow.GetComponentsInChildren<MeshRenderer>()) { if (r.name == "Kontur") r.enabled = false; else r.sharedMaterial = glow; r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; }
        }

        void DrawGhost()
        {
            float t = run.steps * TrickyRun.Dt / (TrickyRun.Dt * TrickyRun.GhostEvery); int i = (int)t;
            bool on = (!Online || duel != null && !Watching) && !run.finished && waiting <= 0f && i + 1 < ghost.Count && run.steps > 10;
            Vector3 at = Vector3.zero;
            if (on)
            {
                var a = ghost[i]; var b = ghost[i + 1];
                at = Vector3.Lerp(a.pos.U(), b.pos.U(), t - i);
                // Never inside the own car: too close and it disappears.
                on = (at - car.transform.position).sqrMagnitude > 3.2f * 3.2f;
                if (on) shadow.transform.SetPositionAndRotation(at, Quaternion.LookRotation(Vector3.Slerp(a.fwd.U(), b.fwd.U(), t - i), Vector3.Slerp(a.up.U(), b.up.U(), t - i)));
            }
            if (shadow.gameObject.activeSelf != on) shadow.gameObject.SetActive(on);
        }
    }
}

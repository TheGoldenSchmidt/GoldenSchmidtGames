using System;
using System.Collections.Generic;
using GSG.ConsoleEdition;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>„race-turn": who drives now, with every tank and best time (seats of the room, 0 = no time).</summary>
    [Serializable] public class RaceTurn { public string type; public float lap, tank, startIn; public int turn; public int[] rank; public float[] fuel, times; }
    [Serializable] public class RaceDuelGoal { public string type = "race-goal"; public int seat; public float time, fuel; }
    /// <summary>Seconds of a decent lap: the room makes the tanks of a Versus from it.</summary>
    [Serializable] public class RaceLap { public string type = "race-lap"; public float time; }

    /// <summary>
    /// Versus: one car on the track, the worst time drives (<see cref="TrickyDuel"/>). On one phone and on the console
    /// the device goes round; online everybody has the own phone, the room says whose turn it is and the others watch.
    /// </summary>
    public partial class TrickyGame
    {
        TrickyDuel duel;
        public TrickyDuel Duel => duel;
        /// <summary>One car per seat of this screen; online the own one and those of the others in <see cref="rivals"/>.</summary>
        RaceVehicle[] crew = Array.Empty<RaceVehicle>();
        float[][] splitsOf; List<GhostFrame>[] ghostOf;
        /// <summary>The next driver is being called; on the console the page asks for a button.</summary>
        bool handing;
        int driver;
        float gaveUpAt = -9f;

        bool Versus => Online ? MatchBridge.Setup.versus : Choice.Versus > 0;
        protected override bool Fits => base.Fits && duel == null;
        /// <summary>Online: the car of somebody else is on the track.</summary>
        bool Watching => duel != null && Online && duel.turn != roomSeats[0];
        /// <summary>The car being watched. The others join with the start (<see cref="JoinRivals"/>), after the first picture.</summary>
        Rival Shown => Watching && duel.turn >= 0 && rivals.Count > 0 ? rivals[Local(duel.turn) - 1] : null;
        int Local(int seat) => Online ? Array.IndexOf(roomSeats, seat) : seat;
        Seat SeatOf(int seat) => seats[Local(seat)];

        RaceVehicle BuildCar(Seat who, Color paint, Color accent)
        {
            var c = RaceGarage.Arrow(world, paint, accent);
            c.AddMarks(0.92f, -1.22f, 0.3f); c.AddFlames(1.25f);
            c.Board(who, 0.86f, 0.38f, -0.28f);
            return c;
        }

        void BuildDuel()
        {
            duel = new TrickyDuel(seats.Count, medals.silver);
            splitsOf = new float[seats.Count][]; ghostOf = new List<GhostFrame>[seats.Count];
            crew = new RaceVehicle[Online ? 1 : seats.Count];
            for (int i = 0; i < crew.Length; i++) { crew[i] = BuildCar(seats[i], seats[i].Color, Palette.Paper); crew[i].name = "Auto " + seats[i].name; }
            driver = duel.turn;
            TakeSeat();
        }

        /// <summary>The car, the time to beat and its ghost belong to whoever drives now.</summary>
        void TakeSeat()
        {
            if (duel.turn >= 0) driver = duel.turn;
            int own = Online ? 0 : driver;
            for (int i = 0; i < crew.Length; i++) crew[i].gameObject.SetActive(i == own && !Watching);
            car = crew[own]; focus = car.transform;
            int ahead = duel.Ahead(driver);
            best = duel.best[driver];
            bestSplits = (ahead >= 0 ? splitsOf[ahead] : null) ?? splitsOf[driver] ?? Array.Empty<float>();
            ghost = (ahead >= 0 ? ghostOf[ahead] : null) ?? ghostOf[driver] ?? pace.ghost;
        }

        /// <summary>One step of the clock costs fuel. False when the lap is over because of it.</summary>
        bool TickTank()
        {
            if (run.finished) return true;
            bool had = !duel.Empty;
            duel.Burn(TrickyRun.Dt);
            if (had && duel.Empty) { Sfx.Play("warn"); Say("Tank leer: letzte Runde!", Palette.Warn, 1.8f); }
            if (!duel.Hopeless(run.Time)) return true;
            GiveUp();
            return false;
        }

        void GiveUp() { run.Retire(); if (!OnTV) hud.SetControlsVisible(false); Sfx.Play("lose", 0.6f); EndLap(0f); }

        /// <summary>„Neustart" while driving. With an empty tank there is no other lap: the second press gives this one up.</summary>
        void Retry()
        {
            if (duel == null) { Again(); return; }
            if (run.finished || handing || Watching) return;
            if (!duel.Empty) { Again(); return; }
            if (Time.unscaledTime - gaveUpAt < 2.5f) { GiveUp(); return; }
            gaveUpAt = Time.unscaledTime;
            Say("Nochmal drücken zum Aufgeben", Palette.Warn, 2f);
        }

        /// <summary>The lap is over: its time, or 0 when it was given up.</summary>
        void EndLap(float time)
        {
            sinceFinish = 0f;
            int seat = duel.turn, ahead = duel.Ahead(seat); float had = duel.best[seat]; bool better = time > 0f && (had <= 0f || time < had);
            if (better) { splitsOf[seat] = run.splits.ToArray(); ghostOf[seat] = new List<GhostFrame>(run.ghost); }
            if (time <= 0f) Say("Tank leer", Palette.Warn, 1.8f);
            else if (better && ahead >= 0 && time < duel.best[ahead]) Say($"An {SeatOf(ahead).name} vorbei!", Palette.Accent, 1.8f);
            else if (!better) Say($"{RaceUi.Delta(time - had)} s", Palette.BarLow, 1.8f);
            else if (ahead < 0) Say("Zeit gesetzt!", Palette.Accent, 1.8f);
            else Say($"Noch {RaceUi.Delta(time - duel.best[ahead])[1..]} s auf {SeatOf(ahead).name}", Palette.Paper, 1.8f);
            // Online the room answers with „race-turn".
            if (Online) MatchBridge.Post(JsonUtility.ToJson(new RaceDuelGoal { seat = seat, time = time, fuel = duel.fuel[seat] }));
            else duel.Finish(time);
            DuelHud();
        }

        /// <summary>A moment after the lap: the same person again, the next one or the result.</summary>
        void NextTurn()
        {
            if (duel.turn < 0) { ShowDuelResult(); return; }
            if (duel.turn == driver) { Again(); return; }
            handing = true;
            var next = SeatOf(duel.turn); int ahead = duel.Ahead(duel.turn);
            string goal = ahead < 0 ? "Setze eine Zeit." : $"Schlage {SeatOf(ahead).name} mit {RaceUi.Time(duel.best[ahead], true)}.";
            goal += duel.fuel[duel.turn] < duel.tank - 0.5f ? $" Im Tank sind noch {RaceUi.Time(duel.fuel[duel.turn])[..^3]} Minuten." : $" Dein Tank reicht für etwa {TrickyDuel.FuelLaps} Runden.";
            Sfx.Play("chime");
            var rows = DuelRows();
            if (OnTV) { console.Flow.HandOver($"{next.name} ist dran", goal, rows.ConvertAll(r => (RaceUi.Rgb(r.color), r.name, r.value)).ToArray()); return; }
            phase = Phase.Ended;
            hud.SetControlsVisible(false); hud.ReleaseAll();
            panel = hud.Panel("Versus · Handy weitergeben", $"{next.name} ist dran", goal, new List<(string, Hud.Tone, Action)> { ("Los!", Hud.Tone.Gold, TakeTurn) });
            foreach (var (color, name, value) in rows) hud.AddRow(panel, color, name, value);
        }

        void TakeTurn() { handing = false; TakeSeat(); Again(); }

        List<(Color color, string name, string value)> DuelRows() => duel.rank.ConvertAll(s => (SeatOf(s).Color, SeatOf(s).name, duel.best[s] > 0f ? RaceUi.Time(duel.best[s], true) : "noch keine Zeit"));

        void ShowDuelResult()
        {
            resultShown = true;
            int first = duel.rank[0]; bool any = duel.best[first] > 0f;
            string heading = any ? $"{SeatOf(first).name} gewinnt!" : "Niemand im Ziel";
            if (any) { Sfx.Play("fanfare"); Fx.Confetti(car.transform.position + Vector3.up * 3f, 90); }
            var rows = DuelRows();
            if (OnTV) { console.Flow.RaceResult(heading, "Versus · " + track.name, rows.ConvertAll(r => (RaceUi.Rgb(r.color), r.name, r.value)).ToArray(), "Revanche"); return; }
            phase = Phase.Ended;
            hud.SetControlsVisible(false); hud.ReleaseAll();
            panel = hud.Panel("Versus · " + track.name, heading, null, new List<(string, Hud.Tone, Action)> { ("Andere Strecke", Hud.Tone.Stone, OtherTrack), ("Revanche", Hud.Tone.Gold, Rematch) });
            foreach (var (color, name, value) in rows) hud.AddRow(panel, color, name, value);
        }

        // ---- online ------------------------------------------------------------------------------

        /// <summary>The room says who drives; for everybody else the camera follows that car.</summary>
        protected override void Turn(RaceTurn now)
        {
            if (duel == null || now.fuel.Length != duel.fuel.Length) return;
            duel.lap = now.lap; duel.tank = now.tank; duel.turn = now.turn;
            Array.Copy(now.fuel, duel.fuel, now.fuel.Length); Array.Copy(now.times, duel.best, now.times.Length);
            duel.rank.Clear(); duel.rank.AddRange(now.rank);
            if (now.turn < 0) { DuelHud(); return; }
            foreach (var r in rivals) r.guest.known = false;
            TakeSeat(); ResetRun(); Remember();
            waiting = Mathf.Max(phase == Phase.Play ? 1.2f : 0f, now.startIn / 1000f);
            hud.SetControlsVisible(ControlsVisible);
            hud.ReleaseAll();
            if (phase != Phase.Play) return;
            Say(Watching ? $"{SeatOf(now.turn).name} ist dran" : "Du bist dran!", Watching ? Palette.Paper : Palette.Accent, Mathf.Min(2.5f, waiting));
            Sfx.Play(Watching ? "blip" : "chime");
        }

        /// <summary>Whoever watches hears the car on the track.</summary>
        void WatchSound(float dt)
        {
            var g = Shown?.guest;
            if (g == null || !g.known) { sound.Drive(0f, false, 0f, false, false, dt); return; }
            sound.Drive(g.vel.Length() / TrickyCar.TopSpeed, true, (g.state & (Slides | Down)) == (Slides | Down) ? 0.7f : 0f, (g.state & Down) == 0, (g.state & Turbo) != 0, dt);
        }

        void AdvanceDuel(float dt)
        {
            if (Watching) return;
            if (waiting > 0f) { waiting -= dt; if (waiting <= 0f) { Say("Los!", Palette.Accent, 0.6f); Sfx.Play("go"); } }
            else Advance(dt);
            TellRoom();
        }

        // ---- HUD ---------------------------------------------------------------------------------

        VisualElement tankBar, board; Label tankText;
        readonly List<(VisualElement row, VisualElement dot, Label name, Label time, VisualElement fuel)> lines = new();

        /// <summary>The tank under the clock and everybody's best time on the left.</summary>
        void BuildDuelHud(VisualElement top, float k)
        {
            var tank = RaceUi.Box(top).Glass(9f * k, 1f).Pad(8f * k, 3f * k); tank.style.flexDirection = FlexDirection.Row; tank.style.alignItems = Align.Center; tank.style.marginTop = 3f;
            RaceUi.Label(tank, "Tank", 11.5f * k, Palette.Paper).style.marginRight = 6f * k;
            var frame = RaceUi.Box(tank, 78f * k, 9f * k).Edge(Palette.Ink, 4.5f * k, 1f); frame.style.backgroundColor = Palette.WithAlpha(Palette.Ink, 0.7f); frame.style.overflow = Overflow.Hidden;
            tankBar = RaceUi.Box(frame); tankBar.style.height = Length.Percent(100f);
            tankText = RaceUi.Label(tank, "", 12f * k, Palette.Paper, false, TextAnchor.MiddleRight); tankText.style.width = 34f * k;
            board = RaceUi.Box(face).Glass(11f * k, 1f).Pad(4f * k, 4f * k);
            if (OnTV) board.At(22f, 20f); else board.At(12f, 62f); // On the phone under the three round buttons.
            for (int i = 0; i < seats.Count; i++)
            {
                var row = RaceUi.Box(board, 158f * k, 17f * k); row.style.flexDirection = FlexDirection.Row; row.style.alignItems = Align.Center; row.Edge(Color.clear, 6f * k, 0f).Pad(4f * k, 0f);
                var dot = RaceUi.Box(row, 9f * k, 9f * k).Edge(Palette.Ink, 4.5f * k, 1f); dot.style.marginRight = 5f * k; dot.style.flexShrink = 0f;
                var name = RaceUi.Label(row, "", 12f * k, Palette.Paper, false, TextAnchor.MiddleLeft); name.style.flexGrow = 1f; name.style.flexShrink = 1f; name.style.flexBasis = 0f; name.style.overflow = Overflow.Hidden; name.style.textOverflow = TextOverflow.Ellipsis;
                var time = RaceUi.Label(row, "", 12f * k, Palette.Paper, false, TextAnchor.MiddleRight);
                var gauge = RaceUi.Box(row, 22f * k, 5f * k).Edge(Palette.Ink, 2.5f * k, 1f); gauge.style.marginLeft = 5f * k; gauge.style.overflow = Overflow.Hidden; gauge.style.backgroundColor = Palette.WithAlpha(Palette.Ink, 0.7f); gauge.style.flexShrink = 0f;
                var fuel = RaceUi.Box(gauge); fuel.style.height = Length.Percent(100f);
                lines.Add((row, dot, name, time, fuel));
            }
        }

        static Color FuelColor(float laps) => laps < 1f ? Palette.Warn : laps < 2f ? Palette.Accent : Palette.TileSafe;

        void DuelHud()
        {
            if (board == null) return;
            int seat = duel.turn >= 0 ? duel.turn : driver, ahead = duel.Ahead(seat);
            target.Set(ahead >= 0 ? $"{SeatOf(ahead).name} {RaceUi.Time(duel.best[ahead])}" : "Zeit setzen");
            targetIcon.style.backgroundColor = ahead >= 0 ? SeatOf(ahead).Color : Palette.Accent;
            for (int i = 0; i < lines.Count; i++)
            {
                var (row, dot, name, time, fuel) = lines[i]; int s = duel.rank[i]; bool now = s == duel.turn;
                dot.style.backgroundColor = SeatOf(s).Color; name.Set(SeatOf(s).name); time.Set(duel.best[s] > 0f ? RaceUi.Time(duel.best[s]) : "–");
                row.style.backgroundColor = now ? Palette.Gold : Color.clear; name.style.color = time.style.color = now ? Palette.Ink : Palette.Paper;
                fuel.style.width = Length.Percent(100f * duel.fuel[s] / duel.tank); fuel.style.backgroundColor = FuelColor(duel.fuel[s] / duel.lap);
            }
            TickTankHud();
        }

        void TickTankHud()
        {
            if (duel.turn < 0) return;
            if (Shown is { } r && r.guest.known) duel.fuel[duel.turn] = Mathf.Min(duel.fuel[duel.turn], r.guest.lean);
            float left = duel.fuel[duel.turn];
            tankBar.style.width = Length.Percent(100f * left / duel.tank); tankBar.style.backgroundColor = FuelColor(left / duel.lap);
            tankText.Set(left <= 0f ? "leer" : RaceUi.Time(left)[..^3]);
            tankText.style.color = left < duel.lap ? Palette.BarLow : Palette.Paper;
            lines[duel.rank.IndexOf(duel.turn)].fuel.style.width = Length.Percent(100f * left / duel.tank);
        }
    }
}

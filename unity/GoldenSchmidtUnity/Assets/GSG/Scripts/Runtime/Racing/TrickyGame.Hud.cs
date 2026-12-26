using System.Collections.Generic;
using GSG.ConsoleEdition;
using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    public partial class TrickyGame
    {
        static readonly Color[] MedalColors = { Palette.Stone2, Palette.Hex("#c9814a"), Palette.Hex("#cfd8ea"), Palette.Gold, Palette.Rune };

        VisualElement face, speedArc, targetIcon, stateBox;
        Label clock, tenths, speed, target, state;
        RaceUi.Pop note, split;
        float shownSpeed;

        void BuildHud(VisualElement root)
        {
            float k = OnTV ? 1.25f : 1f;
            face = RaceUi.Layer(root);
            face.name = "rennen";
            if (!OnTV) face.SendToBack();

            // Clock in the top middle: the one number that counts.
            var top = RaceUi.Box(face).At(0f, OnTV ? 18f : 8f, 0f);
            top.style.alignItems = Align.Center;
            var plate = RaceUi.Box(top).Glass(16f * k).Pad(16f * k, 1f);
            plate.style.flexDirection = FlexDirection.Row; plate.style.alignItems = Align.FlexEnd;
            clock = RaceUi.Label(plate, "0:00", 32f * k, Palette.Paper, true); clock.style.width = 74f * k; clock.style.unityTextAlign = TextAnchor.LowerRight;
            tenths = RaceUi.Label(plate, ".00", 21f * k, Palette.Accent, true); tenths.style.width = 38f * k; tenths.style.unityTextAlign = TextAnchor.LowerLeft; tenths.style.marginBottom = 3f * k;
            if (duel != null) BuildDuelHud(top, k);
            split = new RaceUi.Pop(top, 24f * k); split.Element.style.marginTop = 3f;

            // Next goal: the medal above the own best time.
            var goal = RaceUi.Box(face).Glass(13f * k);
            if (OnTV) goal.At(null, 22f, 26f); else { goal.At(null, 14f); goal.style.left = Length.Percent(50f); goal.style.marginLeft = 94f; }
            goal.style.flexDirection = FlexDirection.Row; goal.style.alignItems = Align.Center; goal.Pad(9f * k, 5f * k);
            targetIcon = RaceUi.Box(goal, 18f * k, 18f * k).Edge(Palette.Ink, 9f * k, 2f); targetIcon.style.marginRight = 6f * k;
            target = RaceUi.Label(goal, "", 13f * k, Palette.Paper);

            // Speed in the bottom middle, between the thumbs.
            speedArc = RaceUi.Box(face, 116f * k, 58f * k).At(null, null, null, OnTV ? 20f : 5f);
            speedArc.style.left = Length.Percent(50f); speedArc.style.marginLeft = -58f * k;
            speedArc.style.alignItems = Align.Center; speedArc.style.justifyContent = Justify.FlexEnd;
            speedArc.generateVisualContent += DrawSpeed;
            speed = RaceUi.Label(speedArc, "0", 28f * k, Palette.Paper, true, TextAnchor.MiddleCenter, 2f);
            RaceUi.Label(speedArc, "km/h", 11f * k, Palette.Paper, false, TextAnchor.MiddleCenter, 1f);

            // What is different right now stays readable beside the speed as long as it lasts.
            var ground = RaceUi.Box(face).At(null, null, null, OnTV ? 30f : 16f); ground.style.left = Length.Percent(OnTV ? 59f : 60f);
            stateBox = RaceUi.Box(ground).Edge(Palette.Ink, 12f * k, 3f).Pad(12f * k, 3f * k); state = RaceUi.Label(stateBox, "", 14f * k, Palette.Ink); stateBox.Show(false);

            var middle = RaceUi.Box(face).At(0f, null, 0f); middle.style.top = Length.Percent(27f); middle.style.alignItems = Align.Center;
            note = new RaceUi.Pop(middle, 36f * k, 3f);
            if (OnTV)
            {
                var help = RaceUi.Box(face).Glass(12f).Pad(12f, 7f).At(22f, null, null, 20f);
                ButtonSigns.Line(help, KeyMap.Reminder(console.Flow), 14f, Palette.Paper, true);
            }
            ResetHud();
        }

        void DrawSpeed(MeshGenerationContext ctx)
        {
            var p = ctx.painter2D; var r = speedArc.contentRect;
            var c = new Vector2(r.width / 2f, r.height - 3f); float R = r.width / 2f - 7f;
            p.lineCap = LineCap.Butt; p.lineWidth = 9f;
            p.strokeColor = Palette.WithAlpha(Palette.Night, 0.72f); p.BeginPath(); p.Arc(c, R, 180f, 360f); p.Stroke();
            float share = Mathf.Clamp01(shownSpeed / 400f);
            if (share <= 0.01f) return;
            p.lineWidth = 5.5f;
            p.strokeColor = run != null && run.EngineOff ? Palette.PartEngine : run != null && run.car.turbo > 0f ? Palette.Rune : share > 0.72f ? Palette.Warn : Palette.Accent;
            p.BeginPath(); p.Arc(c, R, 180f, 180f + 180f * share); p.Stroke();
        }

        void ResetHud()
        {
            if (face == null) return;
            if (duel != null) { DuelHud(); return; }
            int medal = medals.Of(best);
            if (medal < 4) { target.Set($"{Medals.Names[medal + 1].Split('-')[0]} {RaceUi.Time(medals.Time(medal + 1))}"); targetIcon.style.backgroundColor = MedalColors[medal + 1]; }
            else { target.Set($"Bestzeit {RaceUi.Time(best)}"); targetIcon.style.backgroundColor = MedalColors[4]; }
        }

        void Say(string text, Color color, float seconds) => note?.Say(text, color, seconds);

        /// <summary>Difference to the own best run, or to the next medal pace as long as there is none.</summary>
        void Split(int index)
        {
            float now = run.splits[index];
            if (bestSplits.Length > index) { float d = now - bestSplits[index]; split.Say(RaceUi.Delta(d), d <= 0f ? Palette.TileSafe : Palette.BarLow, 1.8f); }
            else
            {
                float goal = pace.splits[index] / pace.result * medals.Time(Mathf.Min(4, medals.Of(best) + 1)), d = now - goal;
                split.Say($"{RaceUi.Time(now)}  {RaceUi.Delta(d)}", d <= 0f ? Palette.TileSafe : Palette.Paper, 1.8f);
            }
        }

        void TickHud(float dt)
        {
            bool title = !OnTV && phase == Phase.Title;
            face.Show(!title && !resultShown && (OnTV || !hud.HasOverlay));
            var other = Shown; bool far = other != null && other.guest.known;
            var text = RaceUi.Time(far ? other.guest.extra + ((other.guest.state & Done) != 0 ? 0f : Mathf.Min(other.guest.age, 0.4f)) : run.Time);
            clock.Set(text[..^3]); tenths.Set(text[^3..]);
            float v = (far ? other.guest.vel.Length() : run.car.Speed) * 3.6f * 1.2f;
            if (duel != null) TickTankHud();
            if (Mathf.Abs(v - shownSpeed) > 0.6f) { shownSpeed = v; speed.Set(Mathf.RoundToInt(v).ToString()); speedArc.MarkDirtyRepaint(); }
            string now = run.finished ? "" : run.EngineOff ? "Motor aus" : run.Pace < 1f ? "Zeitlupe" : run.car.body.grounded && (run.car.body.spot.effect & Effect.Magnet) != 0 ? "Magnetbahn" : run.car.body.grounded && run.car.body.spot.ground == Ground.Ice ? "Eis" : "";
            stateBox.Show(now != "");
            if (now != "" && state.text != now) { state.text = now; stateBox.style.backgroundColor = run.EngineOff ? Palette.PartEngine : now == "Magnetbahn" ? Palette.Hold : Palette.Ice; }
            note.Tick(Time.unscaledDeltaTime); split.Tick(Time.unscaledDeltaTime);
            if (Online && duel == null) { target.Set($"Platz {Place()} von {seats.Count}"); targetIcon.style.backgroundColor = seats[0].Color; }
            if (!OnTV) SetTimer(track.Ahead(track.start, run.car.body.s) / (track.finish - track.start));
        }

        /// <summary>Grand Prix alone: every run so far with its medal, one to four points each.</summary>
        void ShowCup(int medal)
        {
            Cup.Score(track.name, run.result, medal);
            var rows = Cup.runs.ConvertAll(r => (MedalColors[r.medal], r.track, $"{RaceUi.Time(r.time)} (+{r.medal})"));
            string heading = Cup.Last ? $"{Cup.total[0]} von {Cup.stops.Count * 4} Punkten" : medal > 0 ? $"{Medals.Names[medal]}!" : "Im Ziel";
            if (!Cup.Last) rows.Add((Palette.Rune, "Zusammen", $"{Cup.total[0]} von {Cup.stops.Count * 4}"));
            if (OnTV) { console.Flow.RaceResult(heading, CupLine, rows.ConvertAll(r => (RaceUi.Rgb(r.Item1), r.Item2, r.Item3)).ToArray(), Cup.Last ? "Neuer Grand Prix" : "Nächstes Rennen"); return; }
            phase = Phase.Ended;
            hud.SetControlsVisible(false); hud.ReleaseAll();
            panel = hud.Panel(CupLine, heading, null, CupButtons());
            foreach (var (color, name, value) in rows) hud.AddRow(panel, color, name, value);
        }

        void ShowResult()
        {
            resultShown = true;
            int medal = medals.Of(run.result); bool record = Mathf.Approximately(best, run.result);
            string heading = medal > 0 ? medal == 4 ? "Schmidt-Medaille!" : $"{Medals.Names[medal]}!" : "Im Ziel";
            string body = record ? medal > medalBefore && medalBefore > 0 ? $"Neue Bestzeit und zum ersten Mal {Medals.Names[medal]}." : "Neue Bestzeit. Ab jetzt fährt dein eigener Geist mit." : $"Dir fehlen {RaceUi.Delta(run.result - best)[1..]} s auf deine Bestzeit.";
            if (medal < 4) body += $" Für {(medal == 3 ? "die " : "")}{Medals.Names[medal + 1]} brauchst du {RaceUi.Time(medals.Time(medal + 1))}.";
            var rows = new List<(Color, string, string)>();
            if (OnTV) { rows.Add((record ? Palette.TileSafe : Palette.Player(0), "Deine Zeit", RaceUi.Time(run.result, true))); rows.Add((Palette.Accent, "Bestzeit", RaceUi.Time(best, true))); }
            for (int m = 4; m >= 1; m--) rows.Add((MedalColors[m], Medals.Names[m], RaceUi.Time(medals.Time(m)) + (run.result <= medals.Time(m) ? "  ✓" : "")));
            Sfx.Play(medal > 0 ? "chime" : "blip");
            if (Cup != null) { ShowCup(medal); return; }
            if (OnTV) { console.Flow.RaceResult(heading, body, rows.ConvertAll(r => (RaceUi.Rgb(r.Item1), r.Item2, r.Item3)).ToArray(), "Noch eine Fahrt"); return; }
            phase = Phase.Ended;
            hud.SetControlsVisible(false); hud.ReleaseAll();
            panel = hud.Panel("GoldenSchmidts Tricky Tracks · " + track.name, $"{heading} {RaceUi.Time(run.result, true)}", record ? "Neue Bestzeit! Ab jetzt fährt dein eigener Geist mit." : $"{RaceUi.Delta(run.result - best)[1..]} s hinter deiner Bestzeit.", new List<(string, Hud.Tone, System.Action)> { ("Andere Strecke", Hud.Tone.Stone, OtherTrack), ("Noch eine Fahrt", Hud.Tone.Gold, Again) });
            foreach (var (color, name, value) in rows) hud.AddRow(panel, color, name, value);
        }
    }
}
